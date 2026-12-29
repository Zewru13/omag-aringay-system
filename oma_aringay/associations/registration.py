"""The organizations chosen while registering a farmer or fisherfolk: the main one, and any others joined at the same time."""
from rest_framework import serializers


def other_organizations_field(model):
    """The write-only list of the organizations joined besides the main one."""
    return serializers.PrimaryKeyRelatedField(queryset=model.objects.all(), many=True, write_only=True, required=False)


def check_organization_choice(attrs, main_field):
    """Others need a main one; a name given twice (or given as the main one too) is joined once."""
    others = attrs.get('other_organizations')
    if not others:
        return attrs
    main = attrs.get(main_field)
    if main is None:
        raise serializers.ValidationError({'other_organizations': ['Choose the main organization first.']})
    attrs['other_organizations'] = list({o.pk: o for o in others if o.pk != main.pk}.values())
    return attrs


def join_organizations(membership_model, person_field, person, main, others, position=None):
    """One membership row for each, from the date the person was registered; only the first is Main."""
    for organization in [main, *others] if main is not None else []:
        row = {'organization': organization, person_field: person, 'date_joined': person.date_registered.date(),
               'is_main': organization.pk == main.pk}
        if position and organization.pk == main.pk:
            row['position'] = position
        membership_model.objects.create(**row)
