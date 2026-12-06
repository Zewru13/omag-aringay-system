from django.db import migrations


class Migration(migrations.Migration):
    """Staff accounts no longer carry a Sex: the Admin and the Focal Person each have one default avatar."""

    dependencies = [
        ('accounts', '0015_user_sex'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='user',
            name='sex',
        ),
    ]
