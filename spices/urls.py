from django.urls import path
from . import views, admin_api

urlpatterns = [
    # Auth & CSRF
    path('api/csrf/', views.api_csrf, name='api_csrf'),
    path('api/auth/me/', views.api_auth_me, name='api_auth_me'),
    path('api/auth/logout/', views.api_auth_logout, name='api_auth_logout'),

    # Catalog & Reviews
    path('api/home/', views.api_home, name='api_home'),
    path('api/products/', views.api_products, name='api_products'),
    path('api/products/search/', views.search_products, name='search_products'),
    path('api/products/<slug:slug>/', views.api_product_detail, name='api_product_detail'),
    path('api/products/<slug:slug>/review/', views.api_submit_review, name='api_submit_review'),

    # Server-Side Cart
    path('api/cart/', views.api_cart_list, name='api_cart_list'),
    path('api/cart/add/', views.add_to_cart, name='add_to_cart'),
    path('api/cart/update/', views.update_cart, name='update_cart'),
    path('api/cart/remove/', views.remove_from_cart, name='remove_from_cart'),
    path('api/cart/clear/', views.clear_cart, name='clear_cart'),

    # Profile, Checkout, Orders & Contact
    path('api/profile/', views.api_profile, name='api_profile'),
    path('api/checkout/', views.api_checkout, name='api_checkout'),
    path('api/orders/<str:order_ref>/', views.api_order_detail, name='api_order_detail'),
    path('api/contact/', views.api_contact, name='api_contact'),

    # Razorpay Payment & Webhook
    path('api/create-razorpay-order/', views.create_razorpay_order, name='create_razorpay_order'),
    path('api/verify-payment/', views.verify_payment, name='verify_payment'),
    path('api/razorpay-webhook/', views.razorpay_webhook, name='razorpay_webhook'),

    # Enterprise Staff Admin APIs
    path('api/admin/overview/', admin_api.admin_overview, name='admin_overview'),
    path('api/admin/orders/', admin_api.admin_orders_list, name='admin_orders_list'),
    path('api/admin/orders/<int:order_id>/', admin_api.admin_order_update, name='admin_order_update'),
    path('api/admin/products/', admin_api.admin_products_list, name='admin_products_list'),
    path('api/admin/variants/<int:variant_id>/', admin_api.admin_variant_update, name='admin_variant_update'),
    path('api/admin/messages/', admin_api.admin_messages_list, name='admin_messages_list'),
    path('api/admin/messages/<int:message_id>/', admin_api.admin_message_toggle, name='admin_message_toggle'),

    # PDF Receipt Download, Healthcheck & Service Worker
    path('order/receipt/<str:order_ref>/', views.download_receipt, name='download_receipt'),
    path('health/', views.health_check, name='health_check'),
    path('sw.js', views.service_worker, name='service_worker'),
]
