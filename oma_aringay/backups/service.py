"""
System backup and restore (Admin > Backup).

A BACKUP is ONE zip of the whole database and every uploaded file:

    database.json    every record of every app (the format of Django's dumpdata). Sessions, permissions, content types, the admin log, the login-token
                     blacklist and the Backup list itself are left out: they are rebuilt by the system and hold nothing to restore.
    media/<path>     every uploaded file (photos, forms, documents), by its path in the storage; backups are never packed into a backup.
    manifest.json    when, how many records and files, what was left out.

It is made only when the Admin asks, and it is made for download: the zip waits in the file storage under backups/ until the Admin's browser has it, then
the online copy is removed (`remove_online_copy`). The entry in the list is never deleted; it keeps the file's name and SHA-256 fingerprint.

A RESTORE puts a backup back: the uploaded files first, then every record in one database transaction (so a restore that fails changes no record). Before
it starts, a safety backup of how things are now is made, and the restore does not go on without it. Nothing else may be started while one is running.
A restore never replaces the AUDIT LOG: what staff did stays on record, and the restore itself is added to it. A "View history" link of an entry
that no longer matches its record is taken off the entry. Every finished restore keeps a report of what it wrote, removed and skipped.
"""
import hashlib
import json
import logging
import os
import posixpath
import shutil
import tempfile
import threading
import zipfile
from collections import Counter
from datetime import timedelta

from django.apps import apps
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import serializers
from django.core.files import File
from django.core.files.storage import default_storage
from django.core.management.color import no_style
from django.core.management.utils import parse_apps_and_model_labels
from django.db import connections, router, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from auditlog import people, recorder
from auditlog.modules import BACKUP as BACKUP_MODULE

from .models import BackupRecord

logger = logging.getLogger(__name__)

EXCLUDE = ['sessions', 'contenttypes', 'auth.permission', 'admin.logentry', 'token_blacklist', 'backups.backuprecord']
# Left out of a backup, but they point at accounts: emptied by a restore so that no row is left pointing at an account that is no longer there.
# (Everyone signs in again after a restore.)
CLEARED_BY_RESTORE = ['admin.logentry', 'token_blacklist']
# The Audit Log and the notifications. A backup can leave them out (they only grow, and a backup is smaller and quicker without them). They point at
# accounts (an entry names who did something, a notification who it is for), so whatever a restore keeps has those links tidied.
AUDIT_LOG = 'auditlog.auditlogentry'                    # kept by every restore, whatever the file holds
AUDIT_MODELS = [AUDIT_LOG, 'core.notification']
# What a backup holds, in groups the Backup & Restore page shows (the app of each model decides its group; the audit models are their own group).
DATA_GROUPS = [
    {'key': 'accounts', 'label': 'Accounts and logins', 'apps': ['accounts', 'auth'], 'optional': False,
     'description': 'User accounts with their roles (passwords are kept scrambled, as they are in the system) and the links to farmer, fisherfolk and organization records.'},
    {'key': 'farmers', 'label': 'Farmers and farm parcels', 'apps': ['farmers'], 'optional': False,
     'description': 'Registered farmers, their farm parcels, classifications and machinery.'},
    {'key': 'crops', 'label': 'Crop production and settings', 'apps': ['production'], 'optional': False,
     'description': 'Crop records, harvests, activities, disasters and the crop settings lists.'},
    {'key': 'fisheries', 'label': 'Fisherfolk, ponds and stocking', 'apps': ['fisheries'], 'optional': False,
     'description': 'Registered fisherfolk, ponds, stocking records, harvests, catches, disaster logs and the fisheries settings lists.'},
    {'key': 'cycles', 'label': 'Aquaculture cycles and farm visits', 'apps': ['monitoring'], 'optional': False,
     'description': 'Production cycles with their ponds and cages, feeding and health logs, and farm visits.'},
    {'key': 'organizations', 'label': 'Organizations, members and equipment', 'apps': ['associations'], 'optional': False,
     'description': 'Farmers and fisherfolk organizations with their members, officers, equipment and loans.'},
    {'key': 'assistance', 'label': 'Assistance and distributions', 'apps': ['interventions'], 'optional': False,
     'description': 'Assistance given to farmers, fisherfolk and organizations, agencies, types and confirmations.'},
    {'key': 'other', 'label': 'Signatories, imports and other records', 'apps': ['reports', 'core'], 'optional': False,
     'description': 'Report signatories, import batches, PCIC form photos, record locks and profile change requests.'},
    {'key': 'audit', 'label': 'Audit Log', 'apps': [], 'optional': True,
     'description': 'Who did what and when. A restore never replaces it: the Audit Log stays as it is.'},
    {'key': 'notifications', 'label': 'Notifications', 'apps': [], 'optional': True,
     'description': 'The notifications sent to users. A backup is smaller and quicker without them and the Audit Log.'},
]
PREFIX = 'backups'
STALE_AFTER_MINUTES = 30
INSERT_BATCH = 500


class RestoreError(Exception):
    """The chosen file cannot be restored; the message is shown to the Admin."""


def _setting(name, default):
    return getattr(settings, name, default)


# ---------------------------------------------------------------------------------------------------------------------------------- what is backed up

def audit_models():
    """The models of the activity log and the notifications."""
    return list(parse_apps_and_model_labels(AUDIT_MODELS)[0])


def backed_up_models(using='default', include_audit=True):
    """Every model whose records are backed up (and replaced by a restore), in the order `manage.py dumpdata` writes them. Without `include_audit` the
    activity log and the notifications are not in it (and a restore leaves them as they are)."""
    excluded_models, excluded_apps = parse_apps_and_model_labels(EXCLUDE)
    audit = set() if include_audit else set(audit_models())
    for app_config in apps.get_app_configs():
        if app_config.models_module is None or app_config in excluded_apps:
            continue
        for model in app_config.get_models():
            if model in excluded_models or model in audit or model._meta.proxy or not router.allow_migrate_model(using, model):
                continue
            yield model


def group_key(model):
    """The group of DATA_GROUPS a model belongs to."""
    if model in audit_models():
        return 'audit' if model._meta.label_lower == AUDIT_LOG else 'notifications'
    for group in DATA_GROUPS:
        if model._meta.app_label in group['apps']:
            return group['key']
    return 'other'


def model_counts(using='default'):
    """{'app.model': records now} for every model a full backup holds."""
    return {model._meta.label_lower: model._base_manager.using(using).count() for model in backed_up_models(using)}


NOT_A_LIST = 'The database in that file is not a list of records, so it is not a backup made here.'


def zip_counts(zip_path):
    """{'app.model': records} of the backup at `zip_path`, counted in its database.json without changing anything.
    The records are read as records: an Audit Log entry's details also name models, and those are not records."""
    with zipfile.ZipFile(zip_path) as zf, zf.open('database.json') as f:
        data = f.read()
    try:
        return dict(Counter(item['model'] for item in json.loads(data.decode('utf-8-sig'))))
    except (ValueError, TypeError, KeyError):
        raise RestoreError(NOT_A_LIST)


def group_rows(now, in_file=None, audit_in_file=True):
    """The groups of the Backup & Restore page, each with its records now and (for a file being restored) in the file. A group a restore leaves as it
    is (the Audit Log always; the notifications when the file has none) has in_file None and is `kept`."""
    labels = {model._meta.label_lower: group_key(model) for model in backed_up_models()}
    rows = []
    for group in DATA_GROUPS:
        keys = [label for label, key in labels.items() if key == group['key']]
        row = {key: group[key] for key in ('key', 'label', 'description', 'optional')}
        row['count'] = row['now'] = sum(now.get(label, 0) for label in keys)
        if in_file is not None:
            kept = group['key'] == 'audit' or (group['key'] == 'notifications' and not audit_in_file)
            row['in_file'] = None if kept else sum(in_file.get(label, 0) for label in keys)
            row['kept'] = kept
        rows.append(row)
    return rows


def link_tables(model):
    """The automatic in-between models of the model's many-to-many fields (their rows are part of the model's records)."""
    return [f.remote_field.through for f in model._meta.many_to_many if f.remote_field.through._meta.auto_created]


def objects_to_dump(using='default', include_audit=True):
    """Every record to back up, in the same order as `manage.py dumpdata` (app by app, by primary key), minus EXCLUDE.

    It reads each table through the model's BASE manager. Some default managers hide records from the lists (removed assistance,
    purged farm parcels), and a restore replaces the whole table: a record a backup did not hold would be gone for good.

    dumpdata asks the database once more for every record that has a many-to-many field. Over a network that is thousands of round trips
    (a run from GitHub to Supabase did not finish in 20 minutes), so the many-to-many values are prefetched a chunk at a time instead:
    the output is the same, in a handful of queries per model."""
    for model in backed_up_models(using, include_audit):
        queryset = model._base_manager.using(using).order_by(model._meta.pk.name)
        many = [f.name for f in model._meta.many_to_many if f.remote_field.through._meta.auto_created]
        if many:
            queryset = queryset.prefetch_related(*many)
        yield from queryset.iterator(chunk_size=2000)


def dump_database(path, include_audit=True):
    """Write every record to `path` as JSON (the format `manage.py loaddata` reads); returns how many records were written."""
    # Written as UTF-8 explicitly: dumpdata's own --output uses the server's default encoding, which cannot hold a peso sign on every host.
    with open(path, 'w', encoding='utf-8') as out:
        serializers.serialize('json', objects_to_dump(include_audit=include_audit), stream=out)
    with open(path, 'r', encoding='utf-8') as f:
        return len(json.load(f))


def iter_media(storage, folder=''):
    """Every uploaded file's path in the storage, skipping the folder the backups themselves live in."""
    dirs, files = storage.listdir(folder)
    for name in sorted(files):
        yield posixpath.join(folder, name)
    for name in sorted(dirs):
        path = posixpath.join(folder, name)
        if path == PREFIX:
            continue
        yield from iter_media(storage, path)


def add_media(zf, storage, limit):
    """Copy the uploaded files into the zip (up to `limit` bytes in all). Returns (added, skipped, notes)."""
    added = skipped = total = 0
    notes = []
    for path in iter_media(storage):
        try:
            size = storage.size(path)
            if total + size > limit:
                skipped += 1
                notes.append(f'{path} (too large to include)')
                continue
            with storage.open(path, 'rb') as src, zf.open(f'media/{path}', 'w') as dst:
                shutil.copyfileobj(src, dst, 1 << 20)
            added += 1
            total += size
            if added % 25 == 0:
                logger.info('Backup: %s files packed (%s bytes so far)', added, total)
        except Exception as exc:  # one unreadable file must not lose the whole backup
            skipped += 1
            notes.append(f'{path} ({str(exc)[:80]})')
    return added, skipped, notes


def checksum_of(fileobj):
    """SHA-256 of a file (read from where it stands), as hex: the fingerprint that tells one backup file from another."""
    digest = hashlib.sha256()
    while chunk := fileobj.read(1 << 20):
        digest.update(chunk)
    return digest.hexdigest()


# ----------------------------------------------------------------------------------------------------------------------------------------- the list

def default_name(when=None):
    return f'Backup of {timezone.localtime(when or timezone.now()):%b %d, %Y %I:%M %p}'.replace(' 0', ' ')


def maker_name(record):
    """Who made a backup: the name kept as text, else the account's, else the nightly runs of an earlier version."""
    return record.made_by or (record.created_by.username if record.created_by_id else 'Automatic')


def is_busy():
    """True while a backup or a restore is running: nothing else on the Backup page may be started or changed until it is done."""
    mark_stale()
    return BackupRecord.objects.filter(status=BackupRecord.Status.RUNNING).exists()


def mark_stale():
    """One still Running long after it started (the server restarted under it) is Failed, so that the page is not locked for ever."""
    cutoff = timezone.now() - timedelta(minutes=STALE_AFTER_MINUTES)
    BackupRecord.objects.filter(status=BackupRecord.Status.RUNNING, created_at__lt=cutoff).update(
        status=BackupRecord.Status.FAILED, detail='It did not finish (the server restarted or ran out of time).', finished_at=timezone.now())


def remove_online_copy(record):
    """The Admin's browser has the file: take the online copy away. The entry itself stays in the list."""
    if record.file_path:
        try:
            default_storage.delete(record.file_path)
        except Exception:
            logger.warning('Could not remove the online copy %s', record.file_path)
    record.file_path = ''
    record.downloaded_at = record.downloaded_at or timezone.now()
    record.save(update_fields=['file_path', 'downloaded_at'])


def fingerprint_online_copy(record):
    """An entry made before fingerprints were kept: work its fingerprint and file name out from the online copy."""
    changed = []
    if not record.file_name:
        record.file_name = os.path.basename(record.file_path)
        changed.append('file_name')
    if not record.checksum:
        with default_storage.open(record.file_path, 'rb') as f:
            record.checksum = checksum_of(f)
        changed.append('checksum')
    if changed:
        record.save(update_fields=changed)


# -------------------------------------------------------------------------------------------------------------------------------------- make a backup

def run_backup(record_id, include_audit=True):
    """Build the zip for the BackupRecord and save it; the record ends Done or Failed (never left Running). Safe to call from a thread.
    Without `include_audit` the activity log and the notifications are left out (the manifest says so, so a restore knows)."""
    record = BackupRecord.objects.get(pk=record_id)
    workdir = tempfile.mkdtemp(prefix='oma_backup_')
    try:
        db_path = os.path.join(workdir, 'database.json')
        logger.info('Backup %s: dumping the database...', record_id)
        records = dump_database(db_path, include_audit)
        logger.info('Backup %s: database dumped, %s records (%s bytes). Packing the uploaded files...', record_id, records, os.path.getsize(db_path))
        zip_path = os.path.join(workdir, 'backup.zip')
        started = timezone.now()
        with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
            zf.write(db_path, 'database.json')
            files, skipped, notes = add_media(zf, default_storage, _setting('BACKUP_MAX_MEDIA_BYTES', 500 * 1024 * 1024))
            zf.writestr('manifest.json', json.dumps({
                'created_at': started.isoformat(), 'kind': record.kind, 'records': records, 'files': files, 'files_skipped': skipped,
                'made_by': maker_name(record),
                # every list the file covers, with or without entries: a restore must tell "no entries" from "not in this file"
                'models': [model._meta.label_lower for model in backed_up_models(include_audit=include_audit)],
                'audit_included': include_audit, 'left_out': notes[:200],
            }, indent=2))
        # two backups of the same minute do not overwrite each other: the storage adds to the second one's name
        name = f'{PREFIX}/omag-backup-{timezone.localtime(started):%Y-%m-%d-%H%M}.zip'
        logger.info('Backup %s: %s files packed, %s skipped. Saving %s (%s bytes)...', record_id, files, skipped, name, os.path.getsize(zip_path))
        with open(zip_path, 'rb') as f:
            checksum = checksum_of(f)
            f.seek(0)
            saved = default_storage.save(name, File(f))
        record.status, record.file_path, record.size_bytes = BackupRecord.Status.DONE, saved, os.path.getsize(zip_path)
        record.file_name, record.checksum = os.path.basename(saved), checksum
        record.records_count, record.files_count, record.files_skipped = records, files, skipped
        record.detail = ('Left out: ' + '; '.join(notes[:20]) + (' ...' if len(notes) > 20 else '')) if notes else ''
        record.finished_at = timezone.now()
        record.save()
    except Exception as exc:
        logger.exception('Backup %s failed', record_id)
        record.status, record.detail, record.finished_at = BackupRecord.Status.FAILED, str(exc)[:500] or exc.__class__.__name__, timezone.now()
        record.save()
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def in_background(name, work, *args):
    """Run it in a thread: the request that asked answers at once and the Backup page polls the list."""
    def run():
        try:
            work(*args)
        finally:
            connections.close_all()
    threading.Thread(target=run, name=name, daemon=True).start()


def start_backup(record_id, include_audit=True):
    in_background(f'backup-{record_id}', run_backup, record_id, include_audit)


# ------------------------------------------------------------------------------------------------------------------------------------------- restore

def check_backup_file(path):
    """A file chosen for a restore that the history does not know (a backup made on another copy of the system): make sure it is a backup made by this
    page, without loading it. Returns its manifest; raises RestoreError (the message is shown) when it is not one: not a zip, no database.json, no manifest
    from this page, or a database that is not the JSON list of records."""
    manifest = read_backup_zip(path)
    if not all(key in manifest for key in ('created_at', 'records')):
        raise RestoreError('That file has no manifest from this page, so it is not a backup made here.')
    with zipfile.ZipFile(path) as zf, zf.open('database.json') as f:
        start = f.read(64).lstrip(b'\xef\xbb\xbf \t\r\n')
    if not start.startswith(b'['):
        raise RestoreError(NOT_A_LIST)
    return manifest


def name_of_file(manifest):
    """The name a backup file made elsewhere is shown under: its day and time."""
    when = parse_datetime(str(manifest.get('created_at')))
    return default_name(when) if when else 'A backup file'


def read_backup_zip(path):
    """Open a file chosen for a restore and make sure it is one of this system's backups; returns its manifest."""
    try:
        with zipfile.ZipFile(path) as zf:
            names = set(zf.namelist())
            if 'database.json' not in names:
                raise RestoreError('That file is not a backup of this system.')
            try:
                manifest = json.loads(zf.read('manifest.json')) if 'manifest.json' in names else {}
            except ValueError:
                manifest = {}
    except zipfile.BadZipFile:
        raise RestoreError('That file is not a backup of this system.')
    return manifest if isinstance(manifest, dict) else {}


def media_target(name):
    """Where a `media/...` entry of the zip goes in the storage, or '' when it must not be written (not a file, outside the uploads, a backup)."""
    if not name.startswith('media/') or name.endswith('/'):
        return ''
    raw = name[len('media/'):]
    path = posixpath.normpath(raw)
    if path != raw or path.startswith(('/', '../')) or path in ('.', '..') or '\\' in path or ':' in path:
        return ''
    if path == PREFIX or path.startswith(PREFIX + '/'):
        return ''
    return path


def restore_media(zf, storage, workdir):
    """Put the uploaded files of the backup back under their own paths. A file already there and the same size is left as it is;
    files that arrived after the backup are not touched. Returns (written, already there)."""
    written = same = 0
    for number, info in enumerate(zf.infolist()):
        path = media_target(info.filename)
        if not path:
            continue
        if storage.exists(path):
            if storage.size(path) == info.file_size:
                same += 1
                continue
            storage.delete(path)
        local = os.path.join(workdir, f'file_{number}')
        with zf.open(info) as src, open(local, 'wb') as dst:
            shutil.copyfileobj(src, dst, 1 << 20)
        with open(local, 'rb') as f:
            saved = storage.save(path, File(f))
        os.remove(local)
        if posixpath.normpath(saved.replace(os.sep, '/')) != path:
            # The storage kept the old file and put this one beside it under another name: the records would point at the wrong file.
            storage.delete(saved)
            raise RestoreError(f'The file {path} could not be put back, so no record was changed.')
        written += 1
    return written, same


def insert_records(model, objects, using):
    """Insert the records exactly as the backup has them: their own ids, their own dates (no "now" for created/updated), and no signal sent,
    so a restore writes no Audit Log entry for each record it puts back."""
    fields = [f for f in model._meta.local_concrete_fields if not getattr(f, 'generated', False)]
    manager = model._base_manager.using(using)
    for start in range(0, len(objects), INSERT_BATCH):
        manager._insert(objects[start:start + INSERT_BATCH], fields=fields, using=using, raw=True)


def insert_links(model, deserialized, using):
    """The many-to-many links of the model's records (`m2m_data` of each deserialized record)."""
    for field in model._meta.many_to_many:
        through = field.remote_field.through
        if not through._meta.auto_created:
            continue
        own = through._meta.get_field(field.m2m_field_name()).attname
        other = through._meta.get_field(field.m2m_reverse_field_name()).attname
        rows = [through(**{own: item.object.pk, other: pk}) for item in deserialized for pk in (item.m2m_data or {}).get(field.name, [])]
        if rows:
            through._base_manager.using(using).bulk_create(rows, batch_size=INSERT_BATCH)


def remember_who(using):
    """Before the accounts are replaced: every Audit Log entry keeps, as text, the name of whoever did it."""
    Entry = apps.get_model(AUDIT_LOG)
    nameless = Entry._base_manager.using(using).filter(user_name='', user__isnull=False)
    people = get_user_model()._base_manager.using(using).filter(pk__in=nameless.values('user'))
    for person in people:
        nameless.filter(user=person).update(user_name=(person.full_name or person.get_username())[:255], user_email=(person.email or '')[:254])


def keep_links_to_accounts(using, kept):
    """After a restore, for the records it left as they were (`kept` models): one that names an account the restore removed names nobody now
    (one that must have an account, a notification, goes with it)."""
    User = get_user_model()
    accounts = User._base_manager.using(using).values('pk')
    for model in kept:
        for field in model._meta.fields:
            if not field.is_relation or field.related_model is not User:
                continue
            gone = model._base_manager.using(using).exclude(**{f'{field.name}__in': accounts})
            if field.null:
                gone.exclude(**{f'{field.name}__isnull': True}).update(**{field.attname: None})
            else:
                gone.delete()


def make_report(rows, skipped=()):
    """What a restore did, as the Backup & Restore page shows it: `rows` of {key, label, written, removed, skipped, kept}, their totals,
    and the entries that were skipped ({list, name, reason})."""
    return {'rows': rows, 'totals': {key: sum(row[key] for row in rows) for key in ('written', 'removed', 'skipped')}, 'skipped': list(skipped)}


def restore_database(json_path, using='default', include_audit=True):
    """Replace every backed-up record with the records of `json_path`, in ONE transaction: all of it or none of it.
    Returns the report (`make_report`), one row per group of DATA_GROUPS.
    The Audit Log is never replaced. A backup made without the audit trail (`include_audit` False) leaves the notifications as they are too."""
    connection = connections[using]
    models = [model for model in backed_up_models(using, include_audit) if model._meta.label_lower != AUDIT_LOG]
    kept = [model for model in audit_models() if model not in models]
    by_model = {model: [] for model in models}
    with open(json_path, 'r', encoding='utf-8') as f:
        # A field or a model the system no longer has is skipped, so a backup of a slightly older version still goes back in.
        for item in serializers.deserialize('json', f, using=using, ignorenonexistent=True):
            if type(item.object) in by_model:
                by_model[type(item.object)].append(item)
    cleared_models, cleared_apps = parse_apps_and_model_labels(CLEARED_BY_RESTORE)
    cleared = [m for m in apps.get_models() if m in cleared_models or m._meta.app_config in cleared_apps]
    tables = []
    for model in models + cleared:
        tables.append(model)
        tables.extend(link_tables(model))
    quote = connection.ops.quote_name
    counts = {group['key']: {'written': 0, 'removed': 0} for group in DATA_GROUPS}
    with transaction.atomic(using=using):
        remember_who(using)
        for model in models:          # counted before anything goes: removed = there now and not in the file
            now = set(model._base_manager.using(using).values_list('pk', flat=True))
            counts[group_key(model)]['removed'] += len(now - {item.object.pk for item in by_model[model]})
        with connection.constraint_checks_disabled():
            with connection.cursor() as cursor:
                for table in tables:
                    cursor.execute(f'DELETE FROM {quote(table._meta.db_table)}')
            for model in models:
                items = by_model[model]
                if not items:
                    continue
                insert_records(model, [item.object for item in items], using)
                insert_links(model, items, using)
                counts[group_key(model)]['written'] += len(items)
            # The Backup list is not replaced; an entry made by an account that the backup does not have keeps its name (made_by) only.
            accounts = get_user_model()._base_manager.using(using).values('pk')
            BackupRecord.objects.using(using).exclude(created_by__isnull=True).exclude(created_by__in=accounts).update(created_by=None)
            keep_links_to_accounts(using, kept)
            people.drop_stale_links(using)          # a number can belong to someone else now
        # every link between the restored records must hold, or the whole restore is undone
        checked = tables + kept
        connection.check_constraints(table_names=[table._meta.db_table for table in checked])
        # last: PostgreSQL keeps a number counter's new value even when the transaction is undone
        with connection.cursor() as cursor:
            for statement in connection.ops.sequence_reset_sql(no_style(), tables):
                cursor.execute(statement)
    kept_groups = {'audit'} if include_audit else {'audit', 'notifications'}
    return make_report([{'key': group['key'], 'label': group['label'], **counts[group['key']], 'skipped': 0, 'kept': group['key'] in kept_groups}
                        for group in DATA_GROUPS])


def restore_from_zip(zip_path, scope=BackupRecord.Scope.EVERYTHING):
    """Put the backup at `zip_path` back. Everything: the uploaded files, then the records. Settings and lists: the lists only, and no
    uploaded file is touched. Returns (report, files written, files already there)."""
    manifest = read_backup_zip(zip_path)
    include_audit = manifest.get('audit_included', True) is not False       # a backup made before the choice existed holds everything
    workdir = tempfile.mkdtemp(prefix='oma_restore_')
    try:
        with zipfile.ZipFile(zip_path) as zf:
            db_path = os.path.join(workdir, 'database.json')
            with zf.open('database.json') as src, open(db_path, 'wb') as dst:
                shutil.copyfileobj(src, dst, 1 << 20)
            if scope == BackupRecord.Scope.SETTINGS:
                from .settings_restore import restore_settings          # it uses this module
                return restore_settings(db_path, manifest), 0, 0
            written, same = restore_media(zf, default_storage, workdir)
        report = restore_database(db_path, include_audit=include_audit)
        return report, written, same
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def run_restore(restore_id, safety_id, zip_path):
    """The whole restore, for a thread: the safety backup first, then the chosen backup put back. Both entries end Done or Failed.
    `zip_path` is a local copy of the chosen backup, removed at the end."""
    restore = BackupRecord.objects.get(pk=restore_id)
    try:
        run_backup(safety_id)
        safety = BackupRecord.objects.get(pk=safety_id)
        if safety.status != BackupRecord.Status.DONE:
            raise RestoreError(f'The safety backup could not be made, so nothing was restored. ({safety.detail})')
        logger.info('Restore %s: safety backup %s is done. Putting the backup back...', restore_id, safety_id)
        report, written, same = restore_from_zip(zip_path, restore.scope)
        restore.status = BackupRecord.Status.DONE
        restore.report = report
        restore.records_count, restore.files_count = report['totals']['written'], written + same
        restore.detail = ''
    except Exception as exc:
        logger.exception('Restore %s failed', restore_id)
        restore.status = BackupRecord.Status.FAILED
        reason = str(exc)[:400] or exc.__class__.__name__
        restore.detail = reason if isinstance(exc, RestoreError) else f'No record was changed. {reason}'
    finally:
        try:
            os.remove(zip_path)
        except OSError:
            pass
    restore.finished_at = timezone.now()
    # Only these columns: the account that asked may not be in the restored records any more.
    restore.save(update_fields=['status', 'report', 'records_count', 'files_count', 'detail', 'finished_at'])
    if restore.status == BackupRecord.Status.DONE:
        totals = restore.report['totals']
        text = (f'{restore.name} finished ({restore.get_scope_display().lower()}): {totals["written"]:,} written, '
                f'{totals["removed"]:,} removed, {totals["skipped"]:,} skipped')
    else:
        text = f'{restore.name} failed: {restore.detail}'
    recorder.record(get_user_model()._base_manager.filter(username=restore.made_by).first(), 'RESTORE', text, 'backups.backuprecord',
                    user_name=restore.made_by, module=BACKUP_MODULE)


def start_restore(restore_id, safety_id, zip_path):
    in_background(f'restore-{restore_id}', run_restore, restore_id, safety_id, zip_path)
