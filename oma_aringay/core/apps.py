from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'

    def ready(self):
        from . import checks  # noqa: F401  (registers the start-up checks)
        from . import barangay_gate
        barangay_gate.install()   # addresses naming one record outside a Focal Person's barangays are "not found"
