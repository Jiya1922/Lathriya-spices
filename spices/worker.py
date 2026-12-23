import os
import asyncio
import logging
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'spices_project.settings')

logger = logging.getLogger(__name__)


def _ensure_django():
    if not django.conf.settings.configured:
        django.setup()


async def task_process_payment_receipt(ctx, order_id: int, payment_id: str = None, razorpay_order_id: str = None):
    """Idempotent ARQ background task to generate PDF receipt and upload to Supabase Storage."""
    from asgiref.sync import sync_to_async
    from spices.models import Order
    from spices.services.receipt_service import process_payment_receipt

    def _run():
        order = Order.objects.prefetch_related('items', 'user').filter(id=order_id).first()
        if not order:
            logger.warning(f"[ARQ] Order #{order_id} not found for receipt generation.")
            return None
        return process_payment_receipt(order, payment_id=payment_id, razorpay_order_id=razorpay_order_id)

    return await sync_to_async(_run, thread_sensitive=False)()


async def task_send_dispatch_email(ctx, order_id: int):
    """ARQ background task to send dispatch email with tracking number and PDF receipt."""
    from asgiref.sync import sync_to_async
    from spices.models import Order
    from spices.services.email_service import send_order_dispatched_email

    def _run():
        order = Order.objects.prefetch_related('items', 'user').filter(id=order_id).first()
        if not order:
            logger.warning(f"[ARQ] Order #{order_id} not found for dispatch email.")
            return
        send_order_dispatched_email(order, async_send=False)

    await sync_to_async(_run, thread_sensitive=False)()


def enqueue_receipt_task(order, payment_id=None, razorpay_order_id=None):
    """
    Enqueue PDF receipt generation to ARQ + Redis when REDIS_URL is configured.
    Falls back to synchronous execution in local/test environments without Redis.
    """
    redis_url = os.getenv('REDIS_URL', '').strip()
    if not redis_url:
        from spices.services.receipt_service import process_payment_receipt
        return process_payment_receipt(order, payment_id=payment_id, razorpay_order_id=razorpay_order_id)

    async def _push():
        from arq import create_pool
        from arq.connections import RedisSettings
        pool = await create_pool(RedisSettings.from_dsn(redis_url))
        try:
            await pool.enqueue_job('task_process_payment_receipt', order.id, payment_id, razorpay_order_id)
        finally:
            await pool.close()

    try:
        asyncio.run(_push())
        return order.receipt_url
    except Exception as exc:
        logger.warning(f"[ARQ] Enqueue failed ({exc}), running receipt generation synchronously.")
        from spices.services.receipt_service import process_payment_receipt
        return process_payment_receipt(order, payment_id=payment_id, razorpay_order_id=razorpay_order_id)


def enqueue_dispatch_email_task(order):
    """Enqueue dispatch email to ARQ + Redis, or fall back to email_service."""
    redis_url = os.getenv('REDIS_URL', '').strip()
    if not redis_url:
        from spices.services.email_service import send_order_dispatched_email
        return send_order_dispatched_email(order, async_send=True)

    async def _push():
        from arq import create_pool
        from arq.connections import RedisSettings
        pool = await create_pool(RedisSettings.from_dsn(redis_url))
        try:
            await pool.enqueue_job('task_send_dispatch_email', order.id)
        finally:
            await pool.close()

    try:
        asyncio.run(_push())
    except Exception as exc:
        logger.warning(f"[ARQ] Dispatch email enqueue failed ({exc}), falling back.")
        from spices.services.email_service import send_order_dispatched_email
        send_order_dispatched_email(order, async_send=True)


def _get_redis_settings():
    try:
        from arq.connections import RedisSettings
    except ImportError:
        return None
    dsn = os.getenv('REDIS_URL', 'redis://redis:6379/0').strip()
    return RedisSettings.from_dsn(dsn)


class WorkerSettings:
    functions = [task_process_payment_receipt, task_send_dispatch_email]
    redis_settings = _get_redis_settings()
    max_tries = 3
    job_timeout = 120

    @staticmethod
    async def on_startup(ctx):
        _ensure_django()
