from django.apps import AppConfig


class SpicesConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'spices'

    def ready(self):
        import spices.signals  # noqa: F401
