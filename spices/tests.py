import hmac
import hashlib
import json
from unittest.mock import patch, MagicMock

from django.test import TestCase, Client, override_settings
from django.contrib.auth.models import User
from django.urls import reverse

from spices.models import (
    Category, Product, ProductVariant, CartItem,
    UserProfile, Order, OrderItem, Payment, ContactMessage, Review
)


class ServerSideCartTestCase(TestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(
            username='user1', first_name='John', last_name='Doe',
            email='user1@example.com', password='password123'
        )
        self.user2 = User.objects.create_user(
            username='user2', email='user2@example.com', password='password123'
        )
        self.category = Category.objects.create(name='Spices', slug='spices')
        self.product = Product.objects.create(name='Cardamom Powder', slug='cardamom-powder', category=self.category)
        self.variant1 = ProductVariant.objects.create(
            product=self.product, weight='50g', price=150.00, stock_quantity=20, is_default=True
        )
        self.variant2 = ProductVariant.objects.create(
            product=self.product, weight='100g', price=280.00, stock_quantity=10
        )

    def test_anonymous_cart_endpoints_require_login(self):
        client = Client()
        for url in ['/api/cart/', '/api/cart/add/', '/api/cart/update/', '/api/cart/remove/', '/api/cart/clear/']:
            res = client.get(url) if url == '/api/cart/' else client.post(url, data={'variant_id': self.variant1.id, 'quantity': 1}, content_type='application/json')
            self.assertEqual(res.status_code, 401, f"Expected 401 for {url}")
            self.assertTrue(res.json().get('login_required'))

    def test_authenticated_server_side_cart_and_stock_reservation(self):
        client = Client()
        client.force_login(self.user1)

        res = client.post(
            '/api/cart/add/',
            data={'variant_id': self.variant1.id, 'quantity': 2},
            content_type='application/json'
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data['success'])
        self.assertEqual(data['cart_count'], 2)
        self.assertEqual(data['remaining_stock'], 18)

        self.variant1.refresh_from_db()
        self.assertEqual(self.variant1.stock_quantity, 18)
        self.assertEqual(CartItem.objects.get(user=self.user1, variant=self.variant1).quantity, 2)

        res_upd = client.post(
            '/api/cart/update/',
            data={'variant_id': self.variant1.id, 'quantity': 5},
            content_type='application/json'
        )
        self.assertEqual(res_upd.status_code, 200)
        self.assertEqual(res_upd.json()['cart_count'], 5)
        self.assertEqual(res_upd.json()['subtotal'], 750.0)
        self.variant1.refresh_from_db()
        self.assertEqual(self.variant1.stock_quantity, 15)

        res_rem = client.post(
            '/api/cart/remove/',
            data={'variant_id': self.variant1.id},
            content_type='application/json'
        )
        self.assertEqual(res_rem.status_code, 200)
        self.assertEqual(res_rem.json()['cart_count'], 0)
        self.variant1.refresh_from_db()
        self.assertEqual(self.variant1.stock_quantity, 20)
        self.assertFalse(CartItem.objects.filter(user=self.user1).exists())

    def test_user_cart_isolation(self):
        CartItem.objects.create(user=self.user1, variant=self.variant1, quantity=2)
        CartItem.objects.create(user=self.user2, variant=self.variant2, quantity=5)

        client1 = Client()
        client1.force_login(self.user1)
        res1 = client1.get('/api/cart/')
        self.assertEqual(res1.status_code, 200)
        self.assertEqual(len(res1.json()['items']), 1)
        self.assertEqual(res1.json()['items'][0]['variant_id'], self.variant1.id)
        self.assertEqual(res1.json()['subtotal'], 300.0)

        client2 = Client()
        client2.force_login(self.user2)
        res2 = client2.get('/api/cart/')
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(len(res2.json()['items']), 1)
        self.assertEqual(res2.json()['items'][0]['variant_id'], self.variant2.id)
        self.assertEqual(res2.json()['subtotal'], 1400.0)


@override_settings(
    RAZORPAY_KEY_ID='rzp_test_unit_key',
    RAZORPAY_KEY_SECRET='unit_test_secret_12345',
    RAZORPAY_WEBHOOK_SECRET='unit_webhook_secret_67890'
)
class CheckoutPaymentAndSecurityTestCase(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='buyer', first_name='Asha', last_name='Nair',
            email='asha@example.com', password='password123'
        )
        self.profile, _ = UserProfile.objects.get_or_create(user=self.user)
        self.profile.phone = '9876543210'
        self.profile.address = '12 Spice Garden Rd'
        self.profile.state = 'Kerala'
        self.profile.district = 'Idukki'
        self.profile.pincode = '685551'
        self.profile.save()

        self.category = Category.objects.create(name='Cardamom', slug='cardamom')
        self.product = Product.objects.create(name='Green Cardamom', slug='green-cardamom', category=self.category)
        self.variant = ProductVariant.objects.create(
            product=self.product, weight='100g', price=300.00, stock_quantity=20, is_default=True
        )

    def test_incomplete_profile_blocks_checkout(self):
        user2 = User.objects.create_user(username='incomplete', email='inc@example.com', password='password123')
        CartItem.objects.create(user=user2, variant=self.variant, quantity=1)
        client = Client()
        client.force_login(user2)

        res = client.post('/api/checkout/', data={'first_name': '', 'phone': ''}, content_type='application/json')
        self.assertEqual(res.status_code, 400)
        self.assertTrue(res.json().get('profile_incomplete'))

    def test_checkout_validation_rejects_bad_phone_and_pincode(self):
        CartItem.objects.create(user=self.user, variant=self.variant, quantity=1)
        client = Client()
        client.force_login(self.user)

        res = client.post('/api/checkout/', data={
            'first_name': 'Asha', 'phone': '123', 'address': 'Addr',
            'state': 'Kerala', 'district': 'Idukki', 'pincode': '685551'
        }, content_type='application/json')
        self.assertEqual(res.status_code, 400)

        res2 = client.post('/api/checkout/', data={
            'first_name': 'Asha', 'phone': '9876543210', 'address': 'Addr',
            'state': 'Kerala', 'district': 'Idukki', 'pincode': 'BADPIN'
        }, content_type='application/json')
        self.assertEqual(res2.status_code, 400)

    def test_checkout_idempotency_key_prevents_duplicate_orders(self):
        CartItem.objects.create(user=self.user, variant=self.variant, quantity=2)
        client = Client()
        client.force_login(self.user)

        payload = {
            'first_name': 'Asha', 'last_name': 'Nair', 'email': 'asha@example.com',
            'phone': '9876543210', 'address': '12 Spice Garden Rd',
            'state': 'Kerala', 'district': 'Idukki', 'pincode': '685551',
        }
        headers = {'HTTP_X_IDEMPOTENCY_KEY': 'idem-key-12345678'}

        res1 = client.post('/api/checkout/', data=payload, content_type='application/json', **headers)
        res2 = client.post('/api/checkout/', data=payload, content_type='application/json', **headers)

        self.assertEqual(res1.status_code, 200)
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res1.json()['order_id'], res2.json()['order_id'])
        self.assertTrue(res2.json().get('idempotent_replay'))
        self.assertEqual(Order.objects.filter(user=self.user).count(), 1)

    @patch('spices.views.process_payment_receipt', return_value='https://example.com/receipt.pdf')
    @patch('spices.views.razorpay.Client')
    def test_razorpay_order_and_hmac_signature_verification(self, mock_rzp_cls, mock_receipt):
        mock_client = MagicMock()
        mock_client.order.create.return_value = {'id': 'order_RzpTest123', 'amount': 60000, 'currency': 'INR'}
        mock_rzp_cls.return_value = mock_client

        CartItem.objects.create(user=self.user, variant=self.variant, quantity=2)
        client = Client()
        client.force_login(self.user)

        order = Order.objects.create(
            user=self.user, first_name='Asha', last_name='Nair', email='asha@example.com',
            phone='9876543210', address='12 Spice Garden Rd', state='Kerala', district='Idukki',
            pincode='685551', total_amount=600.00, status='PENDING'
        )

        # Create Razorpay order (idempotent)
        r1 = client.post('/api/create-razorpay-order/', data={'order_id': order.id}, content_type='application/json')
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()['razorpay_order']['id'], 'order_RzpTest123')

        r2 = client.post('/api/create-razorpay-order/', data={'order_id': order.id}, content_type='application/json')
        self.assertEqual(r2.status_code, 200)
        self.assertTrue(r2.json().get('idempotent_replay'))
        mock_client.order.create.assert_called_once()

        # Forged signature must fail
        bad_verify = client.post('/api/verify-payment/', data={
            'order_id': order.id,
            'razorpay_order_id': 'order_RzpTest123',
            'razorpay_payment_id': 'pay_Forged999',
            'razorpay_signature': 'invalid_signature',
        }, content_type='application/json')
        self.assertEqual(bad_verify.status_code, 400)
        order.refresh_from_db()
        self.assertEqual(order.status, 'PENDING')

        # Valid HMAC-SHA256 signature must succeed and be idempotent
        rzp_pid = 'pay_Valid123'
        valid_sig = hmac.new(
            b'unit_test_secret_12345',
            f"order_RzpTest123|{rzp_pid}".encode('utf-8'),
            hashlib.sha256
        ).hexdigest()

        ok_verify = client.post('/api/verify-payment/', data={
            'order_id': order.id,
            'razorpay_order_id': 'order_RzpTest123',
            'razorpay_payment_id': rzp_pid,
            'razorpay_signature': valid_sig,
        }, content_type='application/json')
        self.assertEqual(ok_verify.status_code, 200)
        self.assertTrue(ok_verify.json()['success'])
        order.refresh_from_db()
        self.assertEqual(order.status, 'PAID')
        self.assertFalse(CartItem.objects.filter(user=self.user).exists())

        # Replay verify_payment is idempotent
        replay_verify = client.post('/api/verify-payment/', data={
            'order_id': order.id,
            'razorpay_order_id': 'order_RzpTest123',
            'razorpay_payment_id': rzp_pid,
            'razorpay_signature': valid_sig,
        }, content_type='application/json')
        self.assertEqual(replay_verify.status_code, 200)
        self.assertTrue(replay_verify.json().get('idempotent_replay'))

    def test_verify_payment_enforces_csrf(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        res = client.post('/api/verify-payment/', data={'order_id': 1}, content_type='application/json')
        self.assertEqual(res.status_code, 403)

    @patch('spices.views.process_payment_receipt', return_value='https://example.com/receipt.pdf')
    def test_razorpay_webhook_requires_valid_signature(self, mock_receipt):
        order = Order.objects.create(
            user=self.user, first_name='Asha', last_name='Nair', email='asha@example.com',
            phone='9876543210', address='12 Spice Garden Rd', state='Kerala', district='Idukki',
            pincode='685551', total_amount=300.00, status='PENDING', razorpay_order_id='order_Wh123'
        )
        client = Client()
        body = json.dumps({
            'event': 'payment.captured',
            'payload': {'payment': {'entity': {'id': 'pay_Wh999', 'order_id': 'order_Wh123'}}}
        }).encode('utf-8')

        # Missing signature
        res_missing = client.post('/api/razorpay-webhook/', data=body, content_type='application/json')
        self.assertEqual(res_missing.status_code, 400)

        # Invalid signature
        res_bad = client.post(
            '/api/razorpay-webhook/', data=body, content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE='bad_sig'
        )
        self.assertEqual(res_bad.status_code, 400)

        # Valid signature
        good_sig = hmac.new(b'unit_webhook_secret_67890', body, hashlib.sha256).hexdigest()
        res_ok = client.post(
            '/api/razorpay-webhook/', data=body, content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=good_sig
        )
        self.assertEqual(res_ok.status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.status, 'PAID')

    def test_profile_blocks_open_redirect(self):
        client = Client()
        client.force_login(self.user)
        res = client.post('/api/profile/?next=https://evil.example.com/phish', data={
            'first_name': 'Asha', 'last_name': 'Nair',
            'phone': '9876543210', 'address': '12 Rd',
            'state': 'Kerala', 'district': 'Idukki', 'pincode': '685551'
        }, content_type='application/json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['next_url'], '')

    def test_input_sanitization_and_db_search(self):
        client = Client()
        client.post('/api/contact/', data={
            'name': '<script>alert(1)</script>Sinan',
            'email': 'sinan@example.com',
            'phone': '9876543210',
            'message': 'Hello <b>world</b><script>xss()</script>'
        }, content_type='application/json')
        msg = ContactMessage.objects.latest('id')
        self.assertNotIn('<script>', msg.name)
        self.assertNotIn('<script>', msg.message)

        search_res = client.get('/api/products/search/?q=Cardamom')
        self.assertEqual(search_res.status_code, 200)
        products = search_res.json()['products']
        self.assertEqual(len(products), 1)
        self.assertEqual(products[0]['slug'], 'green-cardamom')

        health = client.get('/health/')
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()['status'], 'healthy')

    @override_settings(DEBUG=False, PAYMENT_TEST_BYPASS=False)
    def test_payment_test_bypass_rejected_in_production(self):
        CartItem.objects.create(user=self.user, variant=self.variant, quantity=1)
        order = Order.objects.create(
            user=self.user, first_name='Asha', last_name='Nair', email='asha@example.com',
            phone='9876543210', address='12 Rd', state='Kerala', district='Idukki',
            pincode='685551', total_amount=300.00, status='PENDING', razorpay_order_id='order_test_1'
        )
        client = Client()
        client.force_login(self.user)
        res = client.post('/api/verify-payment/', data={
            'order_id': order.id,
            'razorpay_order_id': 'order_test_1',
            'razorpay_payment_id': 'pay_test_1',
            'razorpay_signature': 'TEST_BYPASS_SIG',
        }, content_type='application/json')
        self.assertEqual(res.status_code, 400)
        order.refresh_from_db()
        self.assertEqual(order.status, 'PENDING')

    @override_settings(DEBUG=True, PAYMENT_TEST_BYPASS=True)
    @patch('spices.worker.enqueue_receipt_task', return_value=None)
    def test_payment_test_bypass_works_only_in_debug(self, mock_receipt):
        CartItem.objects.create(user=self.user, variant=self.variant, quantity=1)
        order = Order.objects.create(
            user=self.user, first_name='Asha', last_name='Nair', email='asha@example.com',
            phone='9876543210', address='12 Rd', state='Kerala', district='Idukki',
            pincode='685551', total_amount=300.00, status='PENDING'
        )
        client = Client()
        client.force_login(self.user)
        r1 = client.post('/api/create-razorpay-order/', data={'order_id': order.id}, content_type='application/json')
        self.assertEqual(r1.status_code, 200)
        self.assertTrue(r1.json().get('test_bypass'))
        rzp_oid = r1.json()['razorpay_order']['id']

        r2 = client.post('/api/verify-payment/', data={
            'order_id': order.id,
            'razorpay_order_id': rzp_oid,
            'razorpay_payment_id': 'pay_test_ok',
            'razorpay_signature': 'TEST_BYPASS_SIG',
        }, content_type='application/json')
        self.assertEqual(r2.status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.status, 'PAID')
