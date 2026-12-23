import os
import re
import json
import hmac
import hashlib
import logging
from decimal import Decimal
from datetime import timedelta

import razorpay
from django.conf import settings
from django.core.cache import cache
from django.contrib.auth import logout as django_logout
from django.contrib.auth.decorators import login_required
from django.db import transaction, connection
from django.db.models import Count, Sum
from django.http import JsonResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.html import strip_tags
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from .models import (
    Category, Product, ProductVariant, Review,
    Order, OrderItem, Payment, CartItem, UserProfile, ContactMessage
)
from spices.services.receipt_service import process_payment_receipt

logger = logging.getLogger(__name__)

RESERVATION_TIMEOUT_MINUTES = 15

_CONTROL_CHARS_RE = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]')
_PHONE_RE = re.compile(r'^\d{10}$')
_PINCODE_RE = re.compile(r'^\d{6}$')
_IDEMPOTENCY_KEY_RE = re.compile(r'^[A-Za-z0-9_\-:.]{8,128}$')


# ---------------------------------------------------------------------------
# Shared Helpers (Sanitization, Auth, Serialization, Cart & Shipping)
# ---------------------------------------------------------------------------

def _sanitize_text(value, max_length=255):
    """Strip HTML tags, control characters, and collapse outer whitespace."""
    if value is None:
        return ''
    cleaned = strip_tags(str(value))
    cleaned = _CONTROL_CHARS_RE.sub('', cleaned).strip()
    if max_length and len(cleaned) > max_length:
        cleaned = cleaned[:max_length].strip()
    return cleaned


def _safe_next_url(request, raw_next, fallback='/profile'):
    """Validate redirect target against current host to prevent Open Redirects."""
    candidate = (raw_next or '').strip()
    if candidate and url_has_allowed_host_and_scheme(
        url=candidate,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return candidate
    return fallback


def _login_required_json():
    return JsonResponse({
        'success': False,
        'login_required': True,
        'error': 'Authentication required. Please log in to continue.'
    }, status=401)


def _get_razorpay_client():
    key_id = getattr(settings, 'RAZORPAY_KEY_ID', '') or ''
    key_secret = getattr(settings, 'RAZORPAY_KEY_SECRET', '') or ''
    if not key_id or not key_secret or 'YOUR_' in key_id or 'YOUR_' in key_secret:
        return None
    return razorpay.Client(auth=(key_id, key_secret))


def _serialize_variant(v):
    return {
        'id': v.id,
        'weight': v.weight,
        'price': float(v.price),
        'stock_quantity': v.stock_quantity,
        'is_default': v.is_default,
    }


def _serialize_product(p):
    return {
        'id': p.id,
        'name': p.name,
        'slug': p.slug,
        'category': {
            'id': p.category.id,
            'name': p.category.name,
            'slug': p.category.slug,
        } if p.category else None,
        'description': p.description or '',
        'benefits': p.get_benefits_list(),
        'ingredients': p.get_ingredients_list(),
        'storage_info': p.storage_info or '',
        'price_notice': p.price_notice or '',
        'image_url': p.get_image_url(),
        'side_image_url': p.get_side_image_url(),
        'package_image_url': p.get_package_image_url(),
        'is_featured': p.is_featured,
        'starting_price': float(p.starting_price),
        'avg_rating': p.avg_rating,
        'review_count': p.review_count,
        'total_stock_quantity': p.total_stock_quantity,
        'variants': [_serialize_variant(v) for v in p.variants.all()],
    }


def _serialize_category(c):
    return {
        'id': c.id,
        'name': c.name,
        'slug': c.slug,
        'description': c.description or '',
        'image_url': c.get_image_url(),
        'product_count': getattr(c, 'products_count', 0),
    }


def _site_config_payload():
    return {
        'store_name': getattr(settings, 'STORE_NAME', 'Lathriya Spices'),
        'tagline': getattr(settings, 'STORE_TAGLINE', ''),
        'email': getattr(settings, 'STORE_EMAIL', ''),
        'location': getattr(settings, 'STORE_LOCATION', ''),
        'fssai_license': getattr(settings, 'STORE_FSSAI_LICENSE', ''),
        'google_login_path': getattr(settings, 'GOOGLE_LOGIN_PATH', '/accounts/google/login/'),
    }


def _serialize_order(order):
    return {
        'id': order.id,
        'order_number': order.display_order_id,
        'first_name': order.first_name,
        'last_name': order.last_name,
        'email': order.email,
        'phone': order.phone,
        'address': order.address,
        'state': order.state,
        'district': order.district,
        'pincode': order.pincode,
        'total_amount': float(order.total_amount),
        'status': order.status,
        'tracking_number': order.tracking_number or '',
        'razorpay_order_id': order.razorpay_order_id or '',
        'razorpay_payment_id': order.razorpay_payment_id or '',
        'receipt_url': f'/order/receipt/{order.display_order_id}/' if order.status == 'PAID' else None,
        'created_at': order.created_at.isoformat(),
        'items': [
            {
                'id': item.id,
                'product_name': item.product_name,
                'quantity': item.quantity,
                'price': float(item.price),
                'subtotal': float(item.price * item.quantity),
            }
            for item in order.items.all()
        ],
    }


def _cart_snapshot(user):
    """Returns (items_list, subtotal_float, cart_count_int) for user's DB cart."""
    db_items = CartItem.objects.filter(user=user).select_related('variant__product')
    items = []
    subtotal = Decimal('0.00')
    cart_count = 0
    for item in db_items:
        item_total = item.variant.price * item.quantity
        subtotal += item_total
        cart_count += item.quantity
        items.append({
            'id': item.id,
            'variant_id': item.variant.id,
            'product_id': item.variant.product.id,
            'product_name': item.variant.product.name,
            'product_slug': item.variant.product.slug,
            'variant_weight': item.variant.weight,
            'price': float(item.variant.price),
            'quantity': item.quantity,
            'stock_quantity': item.variant.stock_quantity,
            'image_url': item.variant.product.get_image_url(),
            'item_total': float(item_total),
            'reserved_at': item.reserved_at.isoformat(),
        })
    return items, float(subtotal), cart_count


def _extract_and_validate_shipping(user, user_profile, data, require_all=True):
    """Sanitizes, validates, and persists shipping fields on User + UserProfile."""
    first_name = _sanitize_text(data.get('first_name') if not require_all else (data.get('first_name') or user.first_name), max_length=100)
    last_name = _sanitize_text(data.get('last_name') if not require_all else (data.get('last_name') or user.last_name), max_length=100)
    phone = _sanitize_text(data.get('phone') if not require_all else (data.get('phone') or user_profile.phone), max_length=15)
    address = _sanitize_text(data.get('address') if not require_all else (data.get('address') or user_profile.address), max_length=500)
    state = _sanitize_text(data.get('state') if not require_all else (data.get('state') or user_profile.state), max_length=100)
    district = _sanitize_text(data.get('district') if not require_all else (data.get('district') or user_profile.district), max_length=100)
    pincode = _sanitize_text(data.get('pincode') if not require_all else (data.get('pincode') or user_profile.pincode), max_length=10)

    if require_all and not (first_name and phone and address and state and district and pincode):
        return None, JsonResponse({
            'success': False,
            'profile_incomplete': True,
            'redirect_url': '/profile?next=/checkout',
            'error': 'Please provide all required shipping details (First Name, Phone, Address, State, District, Pincode).'
        }, status=400)

    if phone and not _PHONE_RE.match(phone):
        return None, JsonResponse({'success': False, 'error': 'Please enter a valid 10-digit mobile number.'}, status=400)
    if pincode and not _PINCODE_RE.match(pincode):
        return None, JsonResponse({'success': False, 'error': 'Please enter a valid 6-digit pincode.'}, status=400)

    if user.first_name != first_name or user.last_name != last_name:
        user.first_name = first_name
        user.last_name = last_name
        user.save(update_fields=['first_name', 'last_name'])

    user_profile.phone = phone
    user_profile.address = address
    user_profile.state = state
    user_profile.district = district
    user_profile.pincode = pincode
    user_profile.save()

    return {
        'first_name': first_name,
        'last_name': last_name,
        'email': _sanitize_text(user.email or data.get('email'), max_length=254),
        'phone': phone,
        'address': address,
        'state': state,
        'district': district,
        'pincode': pincode,
    }, None


def release_expired_cart_reservations(request=None):
    """Batch-release stock reserved by DB cart items older than RESERVATION_TIMEOUT_MINUTES."""
    cutoff = timezone.now() - timedelta(minutes=RESERVATION_TIMEOUT_MINUTES)
    try:
        with transaction.atomic():
            expired_qs = CartItem.objects.select_for_update().filter(reserved_at__lt=cutoff)
            expired_rows = list(expired_qs.values_list('variant_id', 'quantity'))
            if not expired_rows:
                return
            restore_map = {}
            for vid, qty in expired_rows:
                restore_map[vid] = restore_map.get(vid, 0) + qty
            variants = list(ProductVariant.objects.select_for_update().filter(id__in=restore_map.keys()))
            for variant in variants:
                variant.stock_quantity += restore_map[variant.id]
            ProductVariant.objects.bulk_update(variants, ['stock_quantity'])
            expired_qs.delete()
    except Exception as exc:
        logger.warning(f"Failed batch-releasing expired cart items: {exc}")


# ---------------------------------------------------------------------------
# Auth & CSRF Endpoints
# ---------------------------------------------------------------------------

@require_GET
@ensure_csrf_cookie
def api_csrf(request):
    return JsonResponse({'ok': True})


@require_GET
@ensure_csrf_cookie
def api_auth_me(request):
    site = _site_config_payload()
    if not request.user.is_authenticated:
        return JsonResponse({'authenticated': False, 'user': None, 'profile': None, 'cart_count': 0, 'site': site})

    profile_obj, _ = UserProfile.objects.get_or_create(user=request.user)
    cart_count = CartItem.objects.filter(user=request.user).aggregate(total=Sum('quantity'))['total'] or 0

    return JsonResponse({
        'authenticated': True,
        'site': site,
        'user': {
            'id': request.user.id,
            'username': request.user.username,
            'email': request.user.email,
            'first_name': request.user.first_name,
            'last_name': request.user.last_name,
            'is_staff': request.user.is_staff,
        },
        'profile': {
            'phone': profile_obj.phone or '',
            'address': profile_obj.address or '',
            'state': profile_obj.state or '',
            'district': profile_obj.district or '',
            'pincode': profile_obj.pincode or '',
            'is_complete': profile_obj.is_complete,
        },
        'cart_count': cart_count,
    })


@require_POST
def api_auth_logout(request):
    django_logout(request)
    return JsonResponse({'success': True})


# ---------------------------------------------------------------------------
# Catalog & Reviews Endpoints
# ---------------------------------------------------------------------------

CATALOG_CACHE_TTL = 86400  # 24h; immediately invalidated by signals/webhooks on any catalog change

def _cached_json_response(payload, max_age=30):
    resp = JsonResponse(payload)
    resp['Cache-Control'] = f'public, max-age={max_age}, stale-while-revalidate=120'
    return resp


@require_GET
def api_home(request):
    cached = cache.get('catalog:home')
    if cached is not None:
        return _cached_json_response(cached)

    products = list(
        Product.objects.filter(is_featured=True)
        .select_related('category')
        .prefetch_related('variants', 'reviews')[:4]
    )
    if not products:
        products = list(
            Product.objects.all()
            .select_related('category')
            .prefetch_related('variants', 'reviews')[:4]
        )
    categories = Category.objects.annotate(products_count=Count('products')).prefetch_related('products__variants')[:8]
    payload = {
        'products': [_serialize_product(p) for p in products],
        'categories': [_serialize_category(c) for c in categories],
    }
    cache.set('catalog:home', payload, CATALOG_CACHE_TTL)
    return _cached_json_response(payload)


@require_GET
def api_products(request):
    category_slug = _sanitize_text(request.GET.get('category', ''), max_length=100)
    q = _sanitize_text(request.GET.get('q', ''), max_length=100)

    cache_key = f"catalog:products:{category_slug or 'all'}:{q.lower()}"
    cached = cache.get(cache_key)
    if cached is not None:
        return _cached_json_response(cached)

    qs = Product.objects.all().select_related('category').prefetch_related('variants', 'reviews')
    if category_slug and category_slug != 'all':
        qs = qs.filter(category__slug=category_slug)
    if q:
        qs = qs.filter(name__icontains=q)

    categories = Category.objects.annotate(products_count=Count('products')).prefetch_related('products__variants')
    payload = {
        'products': [_serialize_product(p) for p in qs],
        'categories': [_serialize_category(c) for c in categories],
    }
    cache.set(cache_key, payload, CATALOG_CACHE_TTL)
    return _cached_json_response(payload)


@require_GET
def search_products(request):
    q = _sanitize_text(request.GET.get('q', ''), max_length=100)
    if not q:
        return _cached_json_response({'products': []})

    cache_key = f"catalog:search:{q.lower()}"
    cached = cache.get(cache_key)
    if cached is not None:
        return _cached_json_response(cached)

    matches = (
        Product.objects.filter(name__icontains=q)
        .select_related('category')
        .prefetch_related('variants')[:10]
    )
    payload = {
        'products': [
            {
                'name': p.name,
                'slug': p.slug,
                'price': str(p.starting_price),
                'img': p.get_image_url(),
            }
            for p in matches
        ]
    }
    cache.set(cache_key, payload, CATALOG_CACHE_TTL)
    return _cached_json_response(payload)


@require_GET
def api_product_detail(request, slug):
    clean_slug = _sanitize_text(slug, max_length=120)
    cache_key = f"catalog:product:{clean_slug}"
    cached = cache.get(cache_key)

    if cached is None:
        qs = Product.objects.select_related('category').prefetch_related('variants', 'reviews__user')
        product = qs.filter(slug=clean_slug).first()
        if not product and clean_slug.isdigit():
            product = qs.filter(pk=int(clean_slug)).first()
        if not product:
            return JsonResponse({'error': 'Product not found.'}, status=404)

        reviews = [
            {
                'id': r.id,
                'user_id': r.user_id,
                'user_name': r.user.get_full_name() or r.user.username,
                'rating': r.rating,
                'comment': r.comment or '',
                'created_at': r.created_at.isoformat(),
            }
            for r in product.reviews.all()
        ]
        cached = {
            'product': _serialize_product(product),
            'reviews': reviews,
        }
        cache.set(cache_key, cached, CATALOG_CACHE_TTL)

    user_review = None
    public_reviews = []
    for r in cached['reviews']:
        r_pub = {k: v for k, v in r.items() if k != 'user_id'}
        public_reviews.append(r_pub)
        if request.user.is_authenticated and r.get('user_id') == request.user.id:
            user_review = r_pub

    return JsonResponse({
        'product': cached['product'],
        'reviews': public_reviews,
        'user_review': user_review,
    })


@require_POST
def api_submit_review(request, slug):
    if not request.user.is_authenticated:
        return _login_required_json()

    product = Product.objects.filter(slug=_sanitize_text(slug, max_length=120)).first()
    if not product:
        return JsonResponse({'success': False, 'error': 'Product not found.'}, status=404)

    try:
        data = json.loads(request.body) if request.content_type == 'application/json' else request.POST
        rating = int(data.get('rating', 5))
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({'success': False, 'error': 'Invalid review payload.'}, status=400)

    if not (1 <= rating <= 5):
        return JsonResponse({'success': False, 'error': 'Rating must be between 1 and 5.'}, status=400)

    comment = _sanitize_text(data.get('comment', ''), max_length=1000)
    review, _ = Review.objects.update_or_create(
        product=product,
        user=request.user,
        defaults={'rating': rating, 'comment': comment}
    )
    return JsonResponse({
        'success': True,
        'review': {
            'id': review.id,
            'user_name': request.user.get_full_name() or request.user.username,
            'rating': review.rating,
            'comment': review.comment or '',
            'created_at': review.created_at.isoformat(),
        }
    })


# ---------------------------------------------------------------------------
# Server-Side Cart Endpoints
# ---------------------------------------------------------------------------

@require_GET
def api_cart_list(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    release_expired_cart_reservations(request)
    items, subtotal, cart_count = _cart_snapshot(request.user)
    return JsonResponse({'items': items, 'subtotal': subtotal, 'cart_count': cart_count})


@require_POST
def add_to_cart(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    release_expired_cart_reservations(request)

    try:
        data = json.loads(request.body) if request.content_type == 'application/json' else request.POST
        variant_id = int(data.get('variant_id'))
        quantity = int(data.get('quantity', 1))
        is_buy_now = bool(data.get('is_buy_now', False))
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({'success': False, 'error': 'Invalid payload.'}, status=400)

    if quantity <= 0 or quantity > 100:
        return JsonResponse({'success': False, 'error': 'Quantity must be between 1 and 100.'}, status=400)

    try:
        with transaction.atomic():
            variant = ProductVariant.objects.select_for_update().select_related('product').get(id=variant_id)
            cart_item = CartItem.objects.select_for_update().filter(user=request.user, variant=variant).first()
            existing_qty = cart_item.quantity if cart_item else 0

            if is_buy_now:
                other_qs = CartItem.objects.select_for_update().filter(user=request.user).exclude(variant=variant)
                other_rows = list(other_qs.values_list('variant_id', 'quantity'))
                if other_rows:
                    restore_map = {}
                    for vid, q in other_rows:
                        restore_map[vid] = restore_map.get(vid, 0) + q
                    other_vars = list(ProductVariant.objects.select_for_update().filter(id__in=restore_map.keys()))
                    for ov in other_vars:
                        ov.stock_quantity += restore_map[ov.id]
                    ProductVariant.objects.bulk_update(other_vars, ['stock_quantity'])
                    other_qs.delete()
                net_qty = quantity - existing_qty
            else:
                net_qty = quantity

            if net_qty > 0 and variant.stock_quantity < net_qty:
                if variant.stock_quantity <= 0:
                    return JsonResponse({
                        'success': False,
                        'remaining_stock': 0,
                        'variant_id': str(variant.id),
                        'error': f"Sorry, {variant.product.name} ({variant.weight}) is currently out of stock!"
                    }, status=400)
                return JsonResponse({
                    'success': False,
                    'remaining_stock': variant.stock_quantity,
                    'variant_id': str(variant.id),
                    'error': f"Only {variant.stock_quantity} unit(s) available in stock for {variant.product.name} ({variant.weight})."
                }, status=400)

            variant.stock_quantity = max(0, variant.stock_quantity - net_qty)
            variant.save()

            new_q = quantity if is_buy_now else (existing_qty + quantity)
            if cart_item:
                cart_item.quantity = new_q
                cart_item.save()
            else:
                CartItem.objects.create(user=request.user, variant=variant, quantity=new_q)

            total_count = CartItem.objects.filter(user=request.user).aggregate(total=Sum('quantity'))['total'] or 0

            return JsonResponse({
                'success': True,
                'cart_count': total_count,
                'variant_id': str(variant.id),
                'remaining_stock': variant.stock_quantity
            })
    except ProductVariant.DoesNotExist:
        return JsonResponse({'success': False, 'error': 'Invalid product variant.'}, status=400)
    except Exception as e:
        logger.error(f"Error in add_to_cart: {e}", exc_info=True)
        return JsonResponse({'success': False, 'error': 'An unexpected error occurred while updating cart.'}, status=500)


@require_POST
def update_cart(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    release_expired_cart_reservations(request)

    try:
        data = json.loads(request.body) if request.content_type == 'application/json' else request.POST
        variant_id = int(data.get('variant_id'))
        quantity = int(data.get('quantity', 1))
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({'success': False, 'error': 'Invalid payload.'}, status=400)

    if quantity > 100:
        return JsonResponse({'success': False, 'error': 'Maximum quantity per item is 100.'}, status=400)

    try:
        with transaction.atomic():
            variant = ProductVariant.objects.select_for_update().select_related('product').get(id=variant_id)
            cart_item = CartItem.objects.select_for_update().filter(user=request.user, variant=variant).first()
            old_qty = cart_item.quantity if cart_item else 0

            if quantity <= 0:
                if cart_item:
                    variant.stock_quantity += old_qty
                    variant.save()
                    cart_item.delete()
            else:
                delta = quantity - old_qty
                if delta > 0 and variant.stock_quantity < delta:
                    return JsonResponse({
                        'success': False,
                        'remaining_stock': variant.stock_quantity,
                        'variant_id': str(variant.id),
                        'error': f'Only {variant.stock_quantity} additional unit(s) available in stock for {variant.product.name} ({variant.weight}).'
                    }, status=400)

                variant.stock_quantity = max(0, variant.stock_quantity - delta)
                variant.save()

                if cart_item:
                    cart_item.quantity = quantity
                    cart_item.save()
                else:
                    CartItem.objects.create(user=request.user, variant=variant, quantity=quantity)

            _, subtotal, cart_count = _cart_snapshot(request.user)
            return JsonResponse({
                'success': True,
                'subtotal': subtotal,
                'cart_count': cart_count,
                'variant_id': str(variant.id),
                'remaining_stock': variant.stock_quantity
            })
    except ProductVariant.DoesNotExist:
        return JsonResponse({'success': False, 'error': 'Invalid product variant.'}, status=400)
    except Exception as e:
        logger.error(f"Error in update_cart: {e}", exc_info=True)
        return JsonResponse({'success': False, 'error': 'An unexpected error occurred while updating cart.'}, status=500)


@require_POST
def remove_from_cart(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    try:
        data = json.loads(request.body) if request.content_type == 'application/json' else request.POST
        variant_id = int(data.get('variant_id'))
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({'success': False, 'error': 'Invalid payload.'}, status=400)

    try:
        with transaction.atomic():
            variant = ProductVariant.objects.select_for_update().get(id=variant_id)
            cart_item = CartItem.objects.select_for_update().filter(user=request.user, variant=variant).first()
            if cart_item:
                variant.stock_quantity += cart_item.quantity
                variant.save()
                cart_item.delete()

            _, subtotal, cart_count = _cart_snapshot(request.user)
            return JsonResponse({
                'success': True,
                'subtotal': subtotal,
                'cart_count': cart_count,
                'variant_id': str(variant.id),
                'remaining_stock': variant.stock_quantity
            })
    except ProductVariant.DoesNotExist:
        return JsonResponse({'success': False, 'error': 'Invalid product variant.'}, status=400)
    except Exception as e:
        logger.error(f"Error in remove_from_cart: {e}", exc_info=True)
        return JsonResponse({'success': False, 'error': 'An unexpected error occurred while removing item.'}, status=500)


@require_POST
def clear_cart(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    try:
        with transaction.atomic():
            user_qs = CartItem.objects.select_for_update().filter(user=request.user)
            rows = list(user_qs.values_list('variant_id', 'quantity'))
            if rows:
                restore_map = {}
                for vid, qty in rows:
                    restore_map[vid] = restore_map.get(vid, 0) + qty
                variants = list(ProductVariant.objects.select_for_update().filter(id__in=restore_map.keys()))
                for v in variants:
                    v.stock_quantity += restore_map[v.id]
                ProductVariant.objects.bulk_update(variants, ['stock_quantity'])
                user_qs.delete()

            return JsonResponse({'success': True, 'subtotal': 0, 'cart_count': 0})
    except Exception as e:
        logger.error(f"Error in clear_cart: {e}", exc_info=True)
        return JsonResponse({'success': False, 'error': 'An unexpected error occurred while clearing cart.'}, status=500)


# ---------------------------------------------------------------------------
# Profile, Checkout, Payment, Webhook & Receipt Endpoints
# ---------------------------------------------------------------------------

@require_http_methods(['GET', 'POST'])
def api_profile(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    profile_obj, _ = UserProfile.objects.get_or_create(user=request.user)

    if request.method == 'POST':
        try:
            data = json.loads(request.body) if request.content_type == 'application/json' else request.POST
        except json.JSONDecodeError:
            return JsonResponse({'success': False, 'error': 'Invalid JSON payload.'}, status=400)

        shipping, err_resp = _extract_and_validate_shipping(request.user, profile_obj, data, require_all=False)
        if err_resp:
            return err_resp

        safe_next = _safe_next_url(request, request.GET.get('next', ''), fallback='')

        return JsonResponse({
            'success': True,
            'message': 'Profile updated successfully!',
            'next_url': safe_next,
            'profile': {
                **shipping,
                'is_complete': profile_obj.is_complete,
            }
        })

    orders = Order.objects.filter(user=request.user).prefetch_related('items').order_by('-created_at')
    return JsonResponse({
        'profile': {
            'first_name': request.user.first_name,
            'last_name': request.user.last_name,
            'email': request.user.email,
            'phone': profile_obj.phone or '',
            'address': profile_obj.address or '',
            'state': profile_obj.state or '',
            'district': profile_obj.district or '',
            'pincode': profile_obj.pincode or '',
            'is_complete': profile_obj.is_complete,
        },
        'orders': [_serialize_order(o) for o in orders],
    })


@require_POST
def api_checkout(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    release_expired_cart_reservations(request)
    user_profile, _ = UserProfile.objects.get_or_create(user=request.user)

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'success': False, 'error': 'Invalid JSON payload.'}, status=400)

    raw_idem_key = request.headers.get('X-Idempotency-Key') or data.get('idempotency_key') or ''
    idem_key = _sanitize_text(raw_idem_key, max_length=128)
    if idem_key and not _IDEMPOTENCY_KEY_RE.match(idem_key):
        return JsonResponse({'success': False, 'error': 'Invalid idempotency key format.'}, status=400)

    if idem_key:
        existing_order = Order.objects.filter(user=request.user, idempotency_key=idem_key).first()
        if existing_order:
            if existing_order.status == 'PAID':
                return JsonResponse({
                    'success': False,
                    'error': 'This order has already been paid.',
                    'redirect_url': f'/order/success/{existing_order.display_order_id}',
                }, status=409)
            return JsonResponse({
                'success': True,
                'order_id': existing_order.id,
                'order_number': existing_order.display_order_id,
                'amount': float(existing_order.total_amount),
                'idempotent_replay': True,
            })

    shipping, err_resp = _extract_and_validate_shipping(request.user, user_profile, data, require_all=True)
    if err_resp:
        return err_resp

    try:
        with transaction.atomic():
            locked_items = list(CartItem.objects.select_for_update().filter(user=request.user).select_related('variant__product'))
            if not locked_items:
                return JsonResponse({
                    'success': False,
                    'error': 'Your cart is empty or your 15-minute reservation expired. Please add items again.'
                }, status=400)

            server_total = sum((item.variant.price * item.quantity for item in locked_items), Decimal('0.00'))
            if server_total <= 0:
                return JsonResponse({'success': False, 'error': 'Invalid order total.'}, status=400)

            CartItem.objects.filter(user=request.user).update(reserved_at=timezone.now())

            order = Order.objects.create(
                user=request.user,
                total_amount=server_total,
                status='PENDING',
                idempotency_key=idem_key or None,
                **shipping,
            )

            OrderItem.objects.bulk_create([
                OrderItem(
                    order=order,
                    product=item.variant.product,
                    product_name=f"{item.variant.product.name} ({item.variant.weight})",
                    quantity=item.quantity,
                    price=item.variant.price,
                )
                for item in locked_items
            ])

        return JsonResponse({
            'success': True,
            'order_id': order.id,
            'order_number': order.display_order_id,
            'amount': float(order.total_amount),
        })
    except Exception as e:
        logger.error(f"Error in api_checkout: {e}", exc_info=True)
        return JsonResponse({'success': False, 'error': 'Failed to process checkout request.'}, status=500)


@require_POST
def create_razorpay_order(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    try:
        data = json.loads(request.body)
        order_id = int(data.get('order_id'))
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({'success': False, 'error': 'Valid order_id is required.'}, status=400)

    is_test_bypass = bool(getattr(settings, 'PAYMENT_TEST_BYPASS', False) and settings.DEBUG)
    client = None if is_test_bypass else _get_razorpay_client()
    if not is_test_bypass and not client:
        logger.error("Razorpay credentials are missing or unconfigured.")
        return JsonResponse({'success': False, 'error': 'Payment gateway is not configured.'}, status=503)

    try:
        with transaction.atomic():
            order = Order.objects.select_for_update().filter(id=order_id, user=request.user).first()
            if not order:
                return JsonResponse({'success': False, 'error': 'Order not found.'}, status=404)

            if order.status == 'PAID':
                return JsonResponse({'success': False, 'error': 'Order is already paid.'}, status=409)
            if order.status != 'PENDING':
                return JsonResponse({'success': False, 'error': f'Order cannot be paid (status: {order.status}).'}, status=409)

            amount_paise = int((order.total_amount * Decimal('100')).quantize(Decimal('1')))

            if is_test_bypass:
                rzp_oid = order.razorpay_order_id or f"order_test_{order.id}"
                if not order.razorpay_order_id:
                    order.razorpay_order_id = rzp_oid
                    order.save(update_fields=['razorpay_order_id'])
                return JsonResponse({
                    'success': True,
                    'test_bypass': True,
                    'razorpay_order': {
                        'id': rzp_oid,
                        'amount': amount_paise,
                        'currency': 'INR',
                    },
                })

            if order.razorpay_order_id:
                return JsonResponse({
                    'success': True,
                    'razorpay_order': {
                        'id': order.razorpay_order_id,
                        'amount': amount_paise,
                        'currency': 'INR',
                    },
                    'razorpay_key': getattr(settings, 'RAZORPAY_KEY_ID', ''),
                    'idempotent_replay': True,
                })

            razorpay_order = client.order.create({
                'amount': amount_paise,
                'currency': 'INR',
                'receipt': order.display_order_id,
                'payment_capture': '1'
            })

            order.razorpay_order_id = razorpay_order['id']
            order.save(update_fields=['razorpay_order_id'])

            return JsonResponse({
                'success': True,
                'razorpay_order': razorpay_order,
                'razorpay_key': getattr(settings, 'RAZORPAY_KEY_ID', ''),
            })
    except Exception as e:
        logger.error(f"Error creating Razorpay order for Order #{order_id}: {e}", exc_info=True)
        return JsonResponse({'success': False, 'error': 'Unable to initialize payment gateway.'}, status=502)


def _verify_razorpay_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
    secret = getattr(settings, 'RAZORPAY_KEY_SECRET', '') or ''
    if not secret or not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
        return False
    message = f"{razorpay_order_id}|{razorpay_payment_id}".encode('utf-8')
    expected = hmac.new(secret.encode('utf-8'), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, str(razorpay_signature))


@require_POST
def verify_payment(request):
    if not request.user.is_authenticated:
        return _login_required_json()

    try:
        data = json.loads(request.body)
        order_id = int(data.get('order_id'))
        razorpay_order_id = _sanitize_text(data.get('razorpay_order_id', ''), max_length=100)
        razorpay_payment_id = _sanitize_text(data.get('razorpay_payment_id', ''), max_length=100)
        razorpay_signature = _sanitize_text(data.get('razorpay_signature', ''), max_length=255)
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({'success': False, 'error': 'Invalid payment verification payload.'}, status=400)

    if not (razorpay_order_id and razorpay_payment_id and razorpay_signature):
        return JsonResponse({'success': False, 'error': 'Missing Razorpay payment credentials.'}, status=400)

    try:
        with transaction.atomic():
            order = Order.objects.select_for_update().filter(id=order_id, user=request.user).first()
            if not order:
                return JsonResponse({'success': False, 'error': 'Order not found.'}, status=404)

            if order.status == 'PAID':
                return JsonResponse({
                    'success': True,
                    'receipt_url': order.receipt_url,
                    'redirect_url': f'/order/success/{order.display_order_id}',
                    'message': 'Payment already verified.',
                    'idempotent_replay': True,
                })
            if order.status in ('CANCELLED', 'FAILED'):
                return JsonResponse({'success': False, 'error': f'Order is {order.status} and cannot be verified.'}, status=409)

            if order.razorpay_order_id and order.razorpay_order_id != razorpay_order_id:
                logger.warning(f"[SECURITY] Razorpay order mismatch for Order #{order.id}: expected {order.razorpay_order_id}, got {razorpay_order_id}")
                return JsonResponse({'success': False, 'error': 'Order ID mismatch.'}, status=400)

            is_test_bypass_sig = (
                bool(getattr(settings, 'PAYMENT_TEST_BYPASS', False) and settings.DEBUG)
                and razorpay_order_id.startswith('order_test_')
                and razorpay_signature == 'TEST_BYPASS_SIG'
            )

            if not is_test_bypass_sig and not _verify_razorpay_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
                logger.warning(f"[SECURITY] Invalid Razorpay signature for Order #{order.id} by user {request.user.id}")
                Payment.objects.create(
                    order=order,
                    user=request.user,
                    amount=order.total_amount,
                    status='FAILED',
                    razorpay_order_id=razorpay_order_id,
                    razorpay_payment_id=None,
                    razorpay_signature=razorpay_signature,
                )
                return JsonResponse({'success': False, 'error': 'Payment signature verification failed.'}, status=400)

            order.status = 'PAID'
            order.razorpay_order_id = razorpay_order_id
            order.razorpay_payment_id = razorpay_payment_id
            order.razorpay_signature = razorpay_signature
            order.save(update_fields=['status', 'razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature', 'updated_at'])

            Payment.objects.update_or_create(
                order=order,
                razorpay_payment_id=razorpay_payment_id,
                defaults={
                    'user': request.user,
                    'amount': order.total_amount,
                    'status': 'SUCCESS',
                    'razorpay_order_id': razorpay_order_id,
                    'razorpay_signature': razorpay_signature,
                }
            )

            CartItem.objects.filter(user=request.user).delete()

        from spices.worker import enqueue_receipt_task
        receipt_url = enqueue_receipt_task(order, payment_id=razorpay_payment_id, razorpay_order_id=razorpay_order_id)

        return JsonResponse({
            'success': True,
            'receipt_url': receipt_url,
            'redirect_url': f'/order/success/{order.display_order_id}',
            'message': 'Payment verified & receipt processed successfully.'
        })
    except Exception as e:
        logger.error(f"Error in verify_payment: {e}", exc_info=True)
        return JsonResponse({'success': False, 'error': 'Payment verification failed.'}, status=500)


@csrf_exempt
@require_POST
def razorpay_webhook(request):
    webhook_secret = getattr(settings, 'RAZORPAY_WEBHOOK_SECRET', '') or os.getenv('RAZORPAY_WEBHOOK_SECRET', '').strip()
    if not webhook_secret:
        logger.error("RAZORPAY_WEBHOOK_SECRET is not configured; rejecting webhook.")
        return JsonResponse({'error': 'Webhook secret not configured'}, status=500)

    received_signature = request.headers.get('X-Razorpay-Signature', '')
    if not received_signature:
        logger.warning("Razorpay Webhook missing X-Razorpay-Signature header.")
        return JsonResponse({'error': 'Missing webhook signature'}, status=400)

    expected_signature = hmac.new(
        webhook_secret.encode('utf-8'),
        request.body,
        hashlib.sha256
    ).hexdigest()

    if not hmac.compare_digest(expected_signature, received_signature):
        logger.warning("Razorpay Webhook signature verification failed!")
        return JsonResponse({'error': 'Invalid webhook signature'}, status=400)

    try:
        payload = json.loads(request.body)
        event = payload.get('event', '')
        logger.info(f"Razorpay Webhook received event: '{event}'")

        if event in ('payment.captured', 'order.paid'):
            payment_entity = payload.get('payload', {}).get('payment', {}).get('entity', {})
            razorpay_payment_id = _sanitize_text(payment_entity.get('id', ''), max_length=100)
            razorpay_order_id = _sanitize_text(payment_entity.get('order_id', ''), max_length=100)

            if razorpay_payment_id and razorpay_order_id:
                with transaction.atomic():
                    order = (
                        Order.objects.select_for_update().filter(razorpay_order_id=razorpay_order_id).first()
                        or Order.objects.select_for_update().filter(razorpay_payment_id=razorpay_payment_id).first()
                    )
                    if order and order.status != 'PAID':
                        order.status = 'PAID'
                        order.razorpay_payment_id = razorpay_payment_id
                        order.save(update_fields=['status', 'razorpay_payment_id', 'updated_at'])

                        Payment.objects.update_or_create(
                            order=order,
                            razorpay_payment_id=razorpay_payment_id,
                            defaults={
                                'user': order.user,
                                'amount': order.total_amount,
                                'status': 'SUCCESS',
                                'razorpay_order_id': razorpay_order_id,
                            }
                        )
                        CartItem.objects.filter(user=order.user).delete()

                if order:
                    from spices.worker import enqueue_receipt_task
                    enqueue_receipt_task(order, payment_id=razorpay_payment_id, razorpay_order_id=razorpay_order_id)

        return JsonResponse({'status': 'ok', 'message': 'Webhook processed successfully'})
    except Exception as e:
        logger.error(f"Error processing Razorpay webhook: {e}", exc_info=True)
        return JsonResponse({'error': 'Webhook processing error'}, status=500)


@require_GET
def api_order_detail(request, order_ref):
    if not request.user.is_authenticated:
        return _login_required_json()

    clean_ref = _sanitize_text(order_ref, max_length=60)
    qs = Order.objects.prefetch_related('items')
    qs = qs.filter(id=int(clean_ref)) if clean_ref.isdigit() else qs.filter(order_number=clean_ref)

    if not request.user.is_staff:
        qs = qs.filter(user=request.user)

    order = qs.first()
    if not order:
        return JsonResponse({'error': 'Order not found.'}, status=404)

    return JsonResponse({'order': _serialize_order(order)})


@login_required
def download_receipt(request, order_ref):
    order = get_object_or_404(Order, id=int(order_ref)) if str(order_ref).isdigit() else get_object_or_404(Order, order_number=order_ref)

    if order.user != request.user and not request.user.is_staff:
        logger.warning(f"[SECURITY UNAUTHORIZED] User '{request.user}' attempted unauthorized access to Order #{order.display_order_id} receipt.")
        return HttpResponse("Forbidden: You do not have permission to view or download this receipt.", status=403)

    from spices.services.email_service import _get_pdf_bytes_for_order
    pdf_bytes = _get_pdf_bytes_for_order(order)
    if not pdf_bytes:
        return HttpResponse("Receipt could not be generated. Please contact support.", status=500)

    filename = f"Lathriya_Spices_Receipt_{order.display_order_id}.pdf"
    response = HttpResponse(pdf_bytes, content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    return response


@require_POST
def api_contact(request):
    try:
        data = json.loads(request.body) if request.content_type == 'application/json' else request.POST
    except json.JSONDecodeError:
        return JsonResponse({'success': False, 'error': 'Invalid JSON payload.'}, status=400)

    name = _sanitize_text(data.get('name', ''), max_length=150)
    email = _sanitize_text(data.get('email', ''), max_length=254)
    phone = _sanitize_text(data.get('phone', ''), max_length=20)
    message = _sanitize_text(data.get('message', ''), max_length=2000)

    if not (name and email and message):
        return JsonResponse({'success': False, 'error': 'Please fill in Name, Email, and Message.'}, status=400)

    ContactMessage.objects.create(name=name, email=email, phone=phone, message=message)
    return JsonResponse({'success': True, 'message': 'Thank you for reaching out! Our team will respond shortly.'})


def health_check(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return JsonResponse({'status': 'healthy', 'database': 'connected'})
    except Exception:
        return JsonResponse({'status': 'unhealthy', 'database': 'error'}, status=503)


def service_worker(request):
    return HttpResponse("// Service worker placeholder", content_type="application/javascript")


def error_400(request, exception=None):
    return JsonResponse({'error': 'Bad request.'}, status=400)


def error_403(request, exception=None):
    return JsonResponse({'error': 'Forbidden.'}, status=403)


def error_404(request, exception=None):
    return JsonResponse({'error': 'Resource not found.'}, status=404)


def error_500(request):
    return JsonResponse({'error': 'Internal server error.'}, status=500)
