import json
import logging
from decimal import Decimal, InvalidOperation
from functools import wraps

from django.db.models import Sum
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_http_methods

from .models import Order, Product, ProductVariant, ContactMessage
from .views import _sanitize_text, _serialize_order, _serialize_product
from .worker import enqueue_dispatch_email_task

logger = logging.getLogger(__name__)


def staff_required_json(view_func):
    @wraps(view_func)
    def _wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({'error': 'Authentication required.'}, status=401)
        if not request.user.is_staff:
            return JsonResponse({'error': 'Staff access required.'}, status=403)
        return view_func(request, *args, **kwargs)
    return _wrapped


@require_GET
@staff_required_json
def admin_overview(request):
    total_revenue = Order.objects.filter(status='PAID').aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
    paid_orders = Order.objects.filter(status='PAID').count()
    pending_orders = Order.objects.filter(status='PENDING').count()
    total_products = Product.objects.count()
    low_stock_variants = list(
        ProductVariant.objects.filter(stock_quantity__lte=10)
        .select_related('product')
        .order_by('stock_quantity')[:10]
    )
    unread_messages = ContactMessage.objects.filter(is_read=False).count()
    recent_orders = Order.objects.prefetch_related('items').order_by('-created_at')[:8]

    return JsonResponse({
        'kpis': {
            'total_revenue': float(total_revenue),
            'paid_orders': paid_orders,
            'pending_orders': pending_orders,
            'total_products': total_products,
            'low_stock_count': len(low_stock_variants),
            'unread_messages': unread_messages,
        },
        'low_stock': [
            {
                'id': v.id,
                'product_name': v.product.name,
                'weight': v.weight,
                'stock_quantity': v.stock_quantity,
            }
            for v in low_stock_variants
        ],
        'recent_orders': [_serialize_order(o) for o in recent_orders],
    })


@require_GET
@staff_required_json
def admin_orders_list(request):
    status_filter = _sanitize_text(request.GET.get('status', ''), max_length=20).upper()
    qs = Order.objects.prefetch_related('items').order_by('-created_at')
    if status_filter in ('PENDING', 'PAID', 'FAILED', 'CANCELLED'):
        qs = qs.filter(status=status_filter)
    return JsonResponse({'orders': [_serialize_order(o) for o in qs[:100]]})


@require_http_methods(['PATCH'])
@staff_required_json
def admin_order_update(request, order_id):
    order = Order.objects.filter(id=order_id).first()
    if not order:
        return JsonResponse({'error': 'Order not found.'}, status=404)

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload.'}, status=400)

    previous_tracking = (order.tracking_number or '').strip()
    updated_fields = []

    if 'status' in data:
        new_status = _sanitize_text(data['status'], max_length=20).upper()
        if new_status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED'):
            order.status = new_status
            updated_fields.append('status')

    if 'tracking_number' in data:
        new_tracking = _sanitize_text(data['tracking_number'], max_length=100)
        order.tracking_number = new_tracking
        updated_fields.append('tracking_number')

    if updated_fields:
        order.save(update_fields=updated_fields + ['updated_at'])

    if order.tracking_number and order.tracking_number.strip() and order.tracking_number.strip() != previous_tracking:
        enqueue_dispatch_email_task(order)

    return JsonResponse({'success': True, 'order': _serialize_order(order)})


@require_GET
@staff_required_json
def admin_products_list(request):
    products = Product.objects.all().select_related('category').prefetch_related('variants', 'reviews')
    return JsonResponse({'products': [_serialize_product(p) for p in products]})


@require_http_methods(['PATCH'])
@staff_required_json
def admin_variant_update(request, variant_id):
    variant = ProductVariant.objects.select_related('product').filter(id=variant_id).first()
    if not variant:
        return JsonResponse({'error': 'Variant not found.'}, status=404)

    try:
        data = json.loads(request.body)
        if 'stock_quantity' in data:
            stock = int(data['stock_quantity'])
            if stock < 0:
                return JsonResponse({'error': 'Stock cannot be negative.'}, status=400)
            variant.stock_quantity = stock
        if 'price' in data:
            price = Decimal(str(data['price']))
            if price <= 0:
                return JsonResponse({'error': 'Price must be positive.'}, status=400)
            variant.price = price
    except (TypeError, ValueError, InvalidOperation):
        return JsonResponse({'error': 'Invalid numeric value.'}, status=400)

    variant.save()
    return JsonResponse({
        'success': True,
        'variant': {
            'id': variant.id,
            'weight': variant.weight,
            'price': float(variant.price),
            'stock_quantity': variant.stock_quantity,
        }
    })


@require_GET
@staff_required_json
def admin_messages_list(request):
    msgs = ContactMessage.objects.all().order_by('-created_at')[:100]
    return JsonResponse({
        'messages': [
            {
                'id': m.id,
                'name': m.name,
                'email': m.email,
                'phone': m.phone or '',
                'message': m.message,
                'is_read': m.is_read,
                'created_at': m.created_at.isoformat(),
            }
            for m in msgs
        ]
    })


@require_http_methods(['PATCH'])
@staff_required_json
def admin_message_toggle(request, message_id):
    msg = ContactMessage.objects.filter(id=message_id).first()
    if not msg:
        return JsonResponse({'error': 'Message not found.'}, status=404)
    msg.is_read = not msg.is_read
    msg.save(update_fields=['is_read'])
    return JsonResponse({'success': True, 'is_read': msg.is_read})
