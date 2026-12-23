import os
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv
import dj_database_url

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent

DEBUG = os.getenv('DEBUG', 'False').lower() in ('true', '1', 't')

_raw_secret = os.getenv('SECRET_KEY', '').strip()
if not DEBUG and (not _raw_secret or _raw_secret.startswith('django-insecure-')):
    raise ImproperlyConfigured("SECRET_KEY must be set to a strong, non-default value when DEBUG=False.")
SECRET_KEY = _raw_secret or 'django-insecure-dev-only-lathriya-spices-key'

allowed_hosts_env = os.getenv('ALLOWED_HOSTS', '')
if allowed_hosts_env:
    ALLOWED_HOSTS = [h.strip() for h in allowed_hosts_env.split(',') if h.strip()]
elif DEBUG:
    ALLOWED_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'testserver']
else:
    ALLOWED_HOSTS = []

for domain in ['.onrender.com', 'lathriya-spices.onrender.com', 'localhost', '127.0.0.1']:
    if domain not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(domain)

if render_host := os.getenv('RENDER_EXTERNAL_HOSTNAME'):
    if render_host not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(render_host)

SITE_DOMAIN = os.getenv('SITE_DOMAIN', 'lathriyaspices.com').strip()
if SITE_DOMAIN and SITE_DOMAIN not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(SITE_DOMAIN)

USE_HTTPS = os.getenv('USE_HTTPS', 'False' if DEBUG else 'True').lower() in ('true', '1', 't')

# Reverse Proxy & SSL Configuration (For Render, Heroku, Railway, Nginx)
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
USE_X_FORWARDED_HOST = True
USE_X_FORWARDED_PORT = True
ACCOUNT_DEFAULT_HTTP_PROTOCOL = 'https' if USE_HTTPS else 'http'

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'django.contrib.sites',
    
    # Third party apps
    'allauth',
    'allauth.account',
    'allauth.socialaccount',
    'allauth.socialaccount.providers.google',
    
    # Custom app
    'spices',
]

SITE_ID = 1

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
]

try:
    import whitenoise
    MIDDLEWARE.append('whitenoise.middleware.WhiteNoiseMiddleware')
except ImportError:
    pass

MIDDLEWARE.extend([
    'spices.middleware.security.SecurityAndRateLimitMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'allauth.account.middleware.AccountMiddleware',
])

# Security Settings
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'SAMEORIGIN'
CSRF_COOKIE_HTTPONLY = False  # Must be False so frontend JS (AJAX cart, Razorpay verify) can read CSRF token
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_SAMESITE = 'Lax'
if USE_HTTPS:
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_SSL_REDIRECT = os.getenv('SECURE_SSL_REDIRECT', 'True').lower() in ('true', '1', 't')

ROOT_URLCONF = 'spices_project.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'spices_project.wsgi.application'

# Database Configuration with Pooler-Safe Connection Management
DATABASE_URL = os.getenv('DATABASE_URL', '').strip()
DB_HOST = os.getenv('DB_HOST', '').strip()
DB_USER = os.getenv('DB_USER', '').strip()
DB_PASSWORD = os.getenv('DB_PASSWORD', '').strip()
DB_NAME = os.getenv('DB_NAME', 'postgres').strip()
DB_PORT = os.getenv('DB_PORT', '6543').strip()

_is_tx_pooler = (':6543' in DATABASE_URL) or (DB_PORT == '6543')
_conn_max_age = int(os.getenv('DB_CONN_MAX_AGE', '0' if _is_tx_pooler else '60'))
_db_options = {'connect_timeout': int(os.getenv('DB_CONNECT_TIMEOUT', '10'))}
if os.getenv('DB_SSLMODE', '').strip():
    _db_options['sslmode'] = os.getenv('DB_SSLMODE', '').strip()
elif 'supabase.' in DATABASE_URL or 'supabase.' in DB_HOST:
    _db_options['sslmode'] = 'require'

if DATABASE_URL and 'your_supabase_db_password' not in DATABASE_URL:
    DATABASES = {
        'default': dj_database_url.config(
            default=DATABASE_URL,
            conn_max_age=_conn_max_age,
            conn_health_checks=True,
        )
    }
    if DATABASES['default'].get('ENGINE') == 'django.db.backends.postgresql':
        DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = _is_tx_pooler
        DATABASES['default']['OPTIONS'] = {**DATABASES['default'].get('OPTIONS', {}), **_db_options}
elif DB_HOST and DB_USER and DB_PASSWORD and 'your_supabase_db_password' not in DB_PASSWORD:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': DB_NAME,
            'USER': DB_USER,
            'PASSWORD': DB_PASSWORD,
            'HOST': DB_HOST,
            'PORT': DB_PORT,
            'CONN_MAX_AGE': _conn_max_age,
            'CONN_HEALTH_CHECKS': True,
            'DISABLE_SERVER_SIDE_CURSORS': _is_tx_pooler,
            'OPTIONS': _db_options,
        }
    }
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

AUTHENTICATION_BACKENDS = [
    'django.contrib.auth.backends.ModelBackend',
    'allauth.account.auth_backends.AuthenticationBackend',
]

SOCIALACCOUNT_PROVIDERS = {
    'google': {
        'SCOPE': [
            'profile',
            'email',
        ],
        'AUTH_PARAMS': {
            'access_type': 'online',
        },
        'APP': {
            'client_id': os.getenv('GOOGLE_CLIENT_ID', '').strip(),
            'secret': os.getenv('GOOGLE_CLIENT_SECRET', '').strip(),
        }
    }
}

# AllAuth Configuration
ACCOUNT_LOGIN_METHODS = {'email'}
ACCOUNT_EMAIL_VERIFICATION = 'none'
SOCIALACCOUNT_AUTO_SIGNUP = True
SOCIALACCOUNT_QUERY_EMAIL = True
SOCIALACCOUNT_EMAIL_AUTHENTICATION = True
SOCIALACCOUNT_EMAIL_AUTHENTICATION_AUTO_CONNECT = True
SOCIALACCOUNT_STORE_TOKENS = False
SOCIALACCOUNT_ADAPTER = 'spices.adapter.CustomSocialAccountAdapter'
SILENCED_SYSTEM_CHECKS = ['account.W001']
LOGIN_REDIRECT_URL = '/shop'

LOGOUT_REDIRECT_URL = '/'
LOGIN_URL = '/accounts/google/login/'
SOCIALACCOUNT_LOGIN_ON_GET = True

# Session & Cookie Security for OAuth HTTPS Redirects
SESSION_COOKIE_SECURE = USE_HTTPS
CSRF_COOKIE_SECURE = USE_HTTPS
SESSION_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SAMESITE = 'Lax'

# Structured Logging for Detailed Error Visibility in Render/Production Logs
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '[{asctime}] [{levelname}] [{name}] {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'INFO',
    },
    'loggers': {
        'django': {
            'handlers': ['console'],
            'level': 'INFO',
            'propagate': False,
        },
        'django.request': {
            'handlers': ['console'],
            'level': 'ERROR',
            'propagate': False,
        },
        'spices': {
            'handlers': ['console'],
            'level': 'INFO',
            'propagate': False,
        },
    },
}

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'
STATICFILES_DIRS = [BASE_DIR / 'static']
STATIC_ROOT = BASE_DIR / 'staticfiles'

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Razorpay Keys
RAZORPAY_KEY_ID = os.getenv('RAZORPAY_KEY_ID', '').strip()
RAZORPAY_KEY_SECRET = os.getenv('RAZORPAY_KEY_SECRET', '').strip()
RAZORPAY_WEBHOOK_SECRET = os.getenv('RAZORPAY_WEBHOOK_SECRET', '').strip()
PAYMENT_TEST_BYPASS = os.getenv('PAYMENT_TEST_BYPASS', 'False').lower() in ('true', '1', 't')
if PAYMENT_TEST_BYPASS and not DEBUG:
    raise ImproperlyConfigured("PAYMENT_TEST_BYPASS cannot be enabled when DEBUG=False.")

# Media Files & Supabase Storage Configuration (S3 Private Bucket Compatible)
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

SUPABASE_STORAGE_S3_KEY_ID = os.getenv('SUPABASE_STORAGE_S3_KEY_ID', '').strip()
SUPABASE_STORAGE_S3_SECRET_KEY = os.getenv('SUPABASE_STORAGE_S3_SECRET_KEY', '').strip()

if SUPABASE_STORAGE_S3_KEY_ID and SUPABASE_STORAGE_S3_SECRET_KEY and 'your_supabase_s3_access_key' not in SUPABASE_STORAGE_S3_KEY_ID:
    if 'storages' not in INSTALLED_APPS:
        INSTALLED_APPS.append('storages')
    
    AWS_ACCESS_KEY_ID = SUPABASE_STORAGE_S3_KEY_ID
    AWS_SECRET_ACCESS_KEY = SUPABASE_STORAGE_S3_SECRET_KEY
    AWS_STORAGE_BUCKET_NAME = os.getenv('SUPABASE_STORAGE_BUCKET', 'spices-posters').strip()
    AWS_S3_ENDPOINT_URL = os.getenv('SUPABASE_STORAGE_S3_ENDPOINT', '').strip()
    AWS_S3_REGION_NAME = os.getenv('SUPABASE_STORAGE_REGION', 'ap-southeast-1').strip()
    AWS_S3_SIGNATURE_VERSION = 's3v4'
    AWS_QUERYSTRING_AUTH = True  # Generates signed URLs for secure access to private buckets
    AWS_QUERYSTRING_EXPIRES = 604800  # Presigned URLs remain valid and cacheable for 7 days
    AWS_S3_FILE_OVERWRITE = True
    AWS_DEFAULT_ACL = None

    # Aggressive dynamic caching headers for fast image loading
    AWS_S3_OBJECT_PARAMETERS = {
        'CacheControl': 'public, max-age=31536000, must-revalidate',
    }

    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3boto3.S3Boto3Storage",
    }

# Dual Email Configuration (Gmail SMTP & Resend)
EMAIL_PROVIDER = os.getenv('EMAIL_PROVIDER', 'smtp').strip().lower() # 'smtp' or 'resend'

# Gmail SMTP Configuration
EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = 'smtp.gmail.com'
EMAIL_PORT = 587
EMAIL_USE_TLS = True
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '').strip()
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '').strip()
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', f'Lathriya Spices <{EMAIL_HOST_USER}>' if EMAIL_HOST_USER else 'Lathriya Spices <lathriyaspices@gmail.com>')

# Resend API Configuration
RESEND_API_KEY = os.getenv('RESEND_API_KEY', '').strip()
RESEND_FROM_EMAIL = os.getenv('RESEND_FROM_EMAIL', 'Lathriya Spices <onboarding@resend.dev>').strip()

# Storefront Metadata (Env-driven, never hardcoded in frontend)
STORE_NAME = os.getenv('STORE_NAME', 'Lathriya Spices').strip()
STORE_TAGLINE = os.getenv('STORE_TAGLINE', 'Single-origin spices sourced directly from the misty estates of Idukki, Kerala. Hand-graded for aroma, potency, and peak essential oils.').strip()
STORE_EMAIL = os.getenv('STORE_EMAIL', os.getenv('EMAIL_HOST_USER', 'lathriyaspices@gmail.com')).strip()
STORE_LOCATION = os.getenv('STORE_LOCATION', 'Idukki High Ranges, Kerala, India').strip()
STORE_FSSAI_LICENSE = os.getenv('STORE_FSSAI_LICENSE', '21324123000456').strip()
GOOGLE_LOGIN_PATH = os.getenv('GOOGLE_LOGIN_PATH', '/accounts/google/login/').strip()

# Redis Cache Configuration (falls back to LocMemCache in local dev/unit tests)
REDIS_URL = os.getenv('REDIS_URL', '').strip()
if REDIS_URL:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': REDIS_URL,
            'KEY_PREFIX': 'lathriya',
            'TIMEOUT': 300,
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'lathriya-local',
        }
    }


