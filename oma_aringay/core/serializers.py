from rest_framework import serializers

from production.naming import normalize_name

from .models import Notification, RememberedChoice
from .remembered_choices import built_in
from .uniqueness import clashing_name, tidy_name


class NotificationSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            'id', 'actor', 'actor_name', 'verb', 'record_type', 'record_id',
            'record_label', 'detail', 'is_read', 'created_at',
        ]

    def get_actor_name(self, obj):
        if obj.actor:
            return obj.actor.full_name or obj.actor.email
        return 'System'


class RememberedChoiceSerializer(serializers.ModelSerializer):
    """One added name; only the name can change, and not to one the dropdown already has."""

    class Meta:
        model = RememberedChoice
        fields = ['id', 'name']

    def validate_name(self, value):
        name = tidy_name(value)
        if not name:
            raise serializers.ValidationError('Enter a name.')
        others = RememberedChoice.objects.filter(kind=self.instance.kind).exclude(pk=self.instance.pk)
        taken = clashing_name(others, 'name', name) or next((b for b in built_in(self.instance.kind) if normalize_name(b) == normalize_name(name)), None)
        if taken:
            raise serializers.ValidationError(f'"{taken}" is already in the list.')
        return name
