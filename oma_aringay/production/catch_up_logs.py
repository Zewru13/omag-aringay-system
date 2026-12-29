"""Several activities of ONE crop logged together: POST /api/production/monitoring/<id>/logs/catch-up/.

For work that was done but is only being logged now (for example at harvest). Each entry has its own activity, date and details and is
checked exactly like a single log on the crop (CropActivityLogSerializer); it is tied to the schedule step it was ticked from
(target_day) and is late when its date is past that step's deadline. All or nothing: if one entry cannot be saved, none is, and the
answer names it.

    body: { entries: [{ activity_type, target_day, date_of_activity, plant_condition, notes, fertilizer_type, quantity_applied,
                        quantity_unit, pest_disease_name, severity }, ...] }

Who may use it is the same as for a single log: the office, and the farmer (or their cooperative acting for them) for their own crop.
"""
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status as drf_status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStaffOrOwnRecordCitizen
from core.locking import assert_not_locked_by_other
from core.notifications import notify_user, resolve_owner_user

from .bulk_logs import GROWING, SHARED_FIELDS, is_late
from .models import CropMonitoringRecord
from .serializers import CropActivityLogSerializer

MAX_ENTRIES = 100
ENTRY_FIELDS = SHARED_FIELDS + ('target_day',)


class CropActivityCatchUpView(APIView):
    permission_classes = [IsAuthenticated, IsStaffOrOwnRecordCitizen]
    owner_record_type = 'FARMER'   # owner ids here are Farmer pks - a Fisherfolk-linked citizen never passes

    def get_target_owner_id(self, request):
        record = CropMonitoringRecord.objects.filter(pk=self.kwargs.get('monitoring_id')).only('farmer_id').first()
        return record.farmer_id if record else None

    def post(self, request, monitoring_id):
        record = get_object_or_404(CropMonitoringRecord.objects.select_related('crop_type'), pk=monitoring_id)
        entries = request.data.get('entries')
        if not isinstance(entries, list) or not entries or not all(isinstance(e, dict) for e in entries):
            raise ValidationError({'entries': 'Tick at least one activity.'})
        if len(entries) > MAX_ENTRIES:
            raise ValidationError({'entries': f'At most {MAX_ENTRIES} activities can be saved at once.'})
        if record.status not in GROWING:
            raise ValidationError({'detail': f'This crop is not growing any more (it is {record.status}), so an activity cannot be logged on it.'})
        assert_not_locked_by_other(request.user, 'crop', record.id)

        validated, errors = [], []
        for index, entry in enumerate(entries):
            data = {key: entry[key] for key in ENTRY_FIELDS if entry.get(key) not in (None, '')}
            serializer = CropActivityLogSerializer(data=data, context={'request': request, 'monitoring_record': record})
            if serializer.is_valid():
                validated.append(serializer)
            else:
                errors.append({'index': index, 'errors': serializer.errors})
        if errors:
            first = errors[0]
            entry = entries[first['index']]
            name = entry.get('activity_type') or f"Entry {first['index'] + 1}"
            day = entry.get('target_day')
            problem = next(iter(first['errors'].values()))
            message = str(problem[0] if isinstance(problem, (list, tuple)) and problem else problem)
            return Response({'detail': f'{name}{f" (Day {day})" if day is not None else ""}: {message}', 'errors': errors},
                            status=drf_status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            created = [
                serializer.save(
                    monitoring_record=record, recorded_by=request.user,
                    is_late=is_late(record, serializer.validated_data.get('target_day'), serializer.validated_data.get('date_of_activity')),
                )
                for serializer in validated
            ]

        if request.user.role != 'CITIZEN':
            from .views import _crop_record_label
            notify_user(
                recipient=resolve_owner_user(farmer_id=record.farmer_id, farmers_organization_id=record.farmers_organization_id),
                actor=request.user,
                verb=f'logged {len(created)} activit{"y" if len(created) == 1 else "ies"} on',
                record_type='crop',
                record_id=record.id,
                record_label=_crop_record_label(record),
                detail=', '.join(dict.fromkeys(log.activity_type for log in created))[:255],
            )
        return Response({'logged': len(created), 'ids': [log.id for log in created]}, status=drf_status.HTTP_201_CREATED)
