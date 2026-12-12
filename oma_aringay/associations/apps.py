from django.apps import AppConfig


class AssociationsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'associations'

    def ready(self):
        from .acting import install
        from .import_undo_hooks import register
        register()
        install()   # a cooperative working on a member's crops or ponds (associations/acting.py)
