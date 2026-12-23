import os
import json
import logging
import requests
from django.core.cache import cache
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver

from .models import Category, Product, ProductVariant, Review

logger = logging.getLogger(__name__)

CATALOG_CACHE_KEYS = [
    'catalog:home',
    'catalog:products:all',
]


def invalidate_catalog_cache(slug=None, pk=None):
    """Immediately purge Redis/Django catalog caches and notify optional webhook."""
    try:
        cache.delete_many(CATALOG_CACHE_KEYS)
        cache.delete('catalog:products:all:')
        if slug:
            cache.delete(f'catalog:product:{slug}')
        if pk:
            cache.delete(f'catalog:product:{pk}')
        # Clear all catalog:* keys in Redis (works with django-redis / built-in RedisCache)
        if hasattr(cache, 'delete_pattern'):
            cache.delete_pattern('catalog:*')
        elif hasattr(cache, '_cache'):
            try:
                client = cache._cache.get_client(write=True)
                keys = client.keys('*catalog:*')
                if keys:
                    client.delete(*keys)
            except Exception:
                pass
    except Exception as exc:
        logger.warning(f"Cache invalidation warning: {exc}")

    webhook_url = os.getenv('STORE_WEBHOOK_URL', '').strip()
    if webhook_url:
        try:
            requests.post(
                webhook_url,
                data=json.dumps({'event': 'catalog.updated', 'slug': slug or ''}),
                headers={'Content-Type': 'application/json'},
                timeout=2,
            )
        except Exception as exc:
            logger.debug(f"Outbound catalog webhook skipped: {exc}")


@receiver([post_save, post_delete], sender=Category)
def on_category_change(sender, instance, **kwargs):
    invalidate_catalog_cache()


@receiver([post_save, post_delete], sender=Product)
def on_product_change(sender, instance, **kwargs):
    invalidate_catalog_cache(slug=instance.slug, pk=instance.pk)


@receiver([post_save, post_delete], sender=ProductVariant)
def on_variant_change(sender, instance, **kwargs):
    slug = instance.product.slug if instance.product_id else None
    invalidate_catalog_cache(slug=slug, pk=instance.product_id)


@receiver([post_save, post_delete], sender=Review)
def on_review_change(sender, instance, **kwargs):
    slug = instance.product.slug if instance.product_id else None
    invalidate_catalog_cache(slug=slug, pk=instance.product_id)
