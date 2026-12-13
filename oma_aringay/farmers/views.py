from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsAdminOrEvaluator
from accounts.models import User
from accounts.utils import create_inactive_citizen_shell
from associations.models import FarmersOrganizationMember
from core.barangay_scope import ELSEWHERE, is_outside, require_in_scope, scoped
from core.utils import day_range_bounds, filter_people_search, is_plain_int

from . import area_rules, deletion
from .parcel_directory import directory_queryset
from .models import Farmer, FarmCrop, FarmerMachinery, FarmMachinery, FarmParcel, ParcelClassification
from .serializers import (
    FarmCropSerializer,
    FarmerCreateSerializer,
    FarmerDetailSerializer,
    FarmerListSerializer,
    FarmerMachinerySerializer,
    FarmMachinerySerializer,
    FarmParcelDirectorySerializer,
    FarmParcelSerializer,
    ParcelClassificationSerializer,
)


class FarmerListView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return FarmerCreateSerializer

        return FarmerListSerializer

    def get_permissions(self):
        return [IsAuthenticated(), IsAdminOrEvaluator()]

    def get_queryset(self):
        from django.utils.timezone import localdate
        queryset = scoped(Farmer.objects.all(), self.request.user).order_by('-date_registered', '-id')
        if self.request.method == 'GET':
            # The list serializer reads each farmer's memberships and parcels; fetching them for the whole page at
            # once (two queries) instead of per row keeps the list and the name search fast.
            queryset = queryset.prefetch_related(
                Prefetch('farmer_organizations', queryset=FarmersOrganizationMember.objects.select_related('organization')),
                'farm_parcels',
            )
        search = self.request.query_params.get('search')
        gender_filter = self.request.query_params.get('gender')
        is_senior = self.request.query_params.get('is_senior')

        if search:
            # Full-name search fix: a single field's icontains against the
            # whole search string can never match "First Last" against
            # separate first_name/last_name columns — build_name_search_q
            # splits on whitespace and requires every token to hit some name
            # field, so "Juan dela Cruz" correctly matches first_name="Juan"
            # + last_name="Dela Cruz". rsbsa_number/barangay stay whole-
            # string OR alternatives alongside the name match, unchanged.
            queryset = filter_people_search(
                queryset, search,
                name_fields=['first_name', 'middle_name', 'last_name'],
                id_fields=['rsbsa_number'],
                other_fields=['barangay'],
            )

        if gender_filter:
            queryset = queryset.filter(gender__iexact=gender_filter)

        barangay_filter = self.request.query_params.get('barangay')
        if barangay_filter:
            queryset = queryset.filter(barangay__iexact=barangay_filter)

        # Replaces the old FarmParcel.farm_type-based filter (Irrigated/
        # Rainfed/etc.) — that field lives on FarmParcel, not Farmer, and is
        # blank on every real parcel (confirmed against live data), so the
        # old filter never actually narrowed anything. is_farm_laborer is a
        # real Farmer field with real variation in live data (RSBSA/BFAR
        # import's farmworker=YES vs farmer!=YES — see the model's own
        # comment) and already drives this same page's "Farmer Type" badge.
        farmer_type_filter = self.request.query_params.get('is_farm_laborer')
        if farmer_type_filter is not None:
            queryset = queryset.filter(is_farm_laborer=(farmer_type_filter.lower() in ('true', '1')))

        if is_senior and is_senior.lower() == 'true':
            # Senior from the 60th birthday, counted on the Manila calendar day (not the UTC day, which is
            # still "yesterday" for the first 8 hours of each Manila day).
            today = localdate()
            senior_cutoff = today.replace(year=today.year - 60)
            queryset = queryset.filter(birthdate__lte=senior_cutoff)

        is_icc_ip = self.request.query_params.get('is_icc_ip')
        if is_icc_ip is not None:
            queryset = queryset.filter(is_icc_ip_member=(is_icc_ip.lower() in ('true', '1')))

        is_pwd = self.request.query_params.get('is_pwd')
        if is_pwd is not None:
            queryset = queryset.filter(is_pwd=(is_pwd.lower() in ('true', '1')))

        # Batch (Phase B): farmers_organization is no longer a field on
        # Farmer — filters through the real join table instead. distinct()
        # since a farmer could theoretically match via more than one active
        # membership row for the same org id (shouldn't happen given the
        # model's unique_together, but the join can still produce dup rows
        # without it if this filter is ever combined with another join).
        organization_filter = self.request.query_params.get('farmers_organization')
        if organization_filter is not None:
            queryset = queryset.filter(
                farmer_organizations__organization_id=organization_filter,
                farmer_organizations__is_active=True,
            ).distinct()

        # The Add Members table of the organization forms: only farmers who are not (active) members of this organization.
        not_member_of = self.request.query_params.get('not_member_of', '')
        if is_plain_int(not_member_of):
            queryset = queryset.exclude(pk__in=FarmersOrganizationMember.objects.filter(
                organization_id=int(not_member_of), is_active=True).values('farmer_id'))

        registered_from = self.request.query_params.get('registered_from')
        if registered_from:
            bound = day_range_bounds(registered_from)
            if bound:
                queryset = queryset.filter(date_registered__gte=bound)

        registered_to = self.request.query_params.get('registered_to')
        if registered_to:
            bound = day_range_bounds(registered_to, end_of_day=True)
            if bound:
                queryset = queryset.filter(date_registered__lte=bound)

        return queryset

    def perform_create(self, serializer):
        require_in_scope(self.request.user, serializer.validated_data.get('barangay'))   # a Focal Person registers inside their barangays
        # is_farm_laborer farmers never get a citizen account (no farm of
        # their own to report on — same exclusion create_citizen_accounts
        # applies). Everyone else gets an inactive shell immediately, ready
        # for a later in-person "Set Up Account" visit
        # (ActivateCitizenAccountButton / SetCitizenPasswordView) — staff no
        # longer type or see a password at enrollment time.
        with transaction.atomic():
            serializer.save(registered_by=self.request.user)
            farmer = serializer.instance
            if not farmer.is_farm_laborer:
                create_inactive_citizen_shell(User.LinkedRecordType.FARMER, farmer, email=farmer.email)


class FarmerCreateView(generics.CreateAPIView):
    """
    NOTE: not called by any current frontend code — AddFarmerModal.jsx
    posts to '/farmers/' (FarmerListView above), not '/farmers/create/'.
    Kept in the same shape as FarmerListView.perform_create so it doesn't
    silently regress if something starts using it.
    """
    queryset = Farmer.objects.all()
    serializer_class = FarmerCreateSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def perform_create(self, serializer):
        require_in_scope(self.request.user, serializer.validated_data.get('barangay'))   # a Focal Person registers inside their barangays
        with transaction.atomic():
            serializer.save(registered_by=self.request.user)
            farmer = serializer.instance
            if not farmer.is_farm_laborer:
                create_inactive_citizen_shell(User.LinkedRecordType.FARMER, farmer, email=farmer.email)


class FarmerDetailView(generics.RetrieveUpdateAPIView):
    queryset = Farmer.objects.all()
    serializer_class = FarmerDetailSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    http_method_names = ['get', 'patch']
    lookup_field = 'id'

    def perform_update(self, serializer):
        if 'barangay' in serializer.validated_data:   # a Focal Person cannot move a record out of their barangays
            require_in_scope(self.request.user, serializer.validated_data['barangay'])
        serializer.save()


class FarmerDeleteView(generics.DestroyAPIView):
    """Remove a farmer that was registered by mistake. Admin only, and only a farmer with nothing recorded: no parcels, crops, assistance,
    visits, machinery, organization memberships or loans (see farmers/deletion.py), and no working login. The waiting login that was made at
    registration is removed with the farmer. Nothing on the screens calls this."""
    queryset = Farmer.objects.all()
    serializer_class = FarmerDetailSerializer
    permission_classes = [IsAuthenticated, IsAdmin]
    lookup_field = 'id'

    def destroy(self, request, *args, **kwargs):
        farmer = self.get_object()
        with transaction.atomic():
            reasons = deletion.reasons_to_keep(farmer)
            if reasons:
                return Response({'detail': 'This farmer cannot be deleted: ' + '; '.join(reasons) + '. Only a farmer with nothing recorded can be deleted.'},
                                status=status.HTTP_409_CONFLICT)
            deletion.remove_waiting_accounts(farmer)
            farmer.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FarmParcelListView(generics.ListCreateAPIView):
    serializer_class = FarmParcelSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    pagination_class = None

    def get_queryset(self):
        return FarmParcel.objects.filter(
            farmer_id=self.kwargs['farmer_id'],
        ).order_by('id')

    def perform_create(self, serializer):
        serializer.save(farmer_id=self.kwargs['farmer_id'], created_by=self.request.user)


class FarmParcelDirectoryView(generics.ListAPIView):
    """Every farm parcel of every farmer, one row each, for the Crop Records page. The crop records on a parcel are
    read from the crop monitoring list (`?farm_parcel=<id>`) when its row is opened. Staff only."""
    serializer_class = FarmParcelDirectorySerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def get_queryset(self):
        # the filters, the crop count and the sort (?ordering=name|crops|crops_asc|area|number) live in parcel_directory.py
        return scoped(directory_queryset(self.request.query_params), self.request.user)


class MyFarmParcelListView(generics.ListAPIView):
    """A farmer citizen's OWN registered parcels, read-only. The staff parcel
    list is admin/evaluator-only, so the citizen app had no way to count a
    farmer's parcels; this serves only the parcels of the farmer the signed-in
    account is linked to, and nothing for anyone else."""
    serializer_class = FarmParcelSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        farmer_id = user.get_linked_farmer_id() if user.role == 'CITIZEN' else None
        return FarmParcel.objects.filter(farmer_id=farmer_id if farmer_id else -1).order_by('id')


class ParcelClassificationListCreateView(generics.ListCreateAPIView):
    """The managed list of parcel classifications. Everyone signed in reads it (the parcel forms use it); only staff change it."""
    serializer_class = ParcelClassificationSerializer
    pagination_class = None

    def get_queryset(self):
        return sorted(ParcelClassification.objects.all(), key=lambda c: c.name.lower())

    def get_permissions(self):
        if self.request.method == 'GET':
            return [IsAuthenticated()]
        return [IsAuthenticated(), IsAdminOrEvaluator()]


class ParcelClassificationDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ParcelClassificationSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    queryset = ParcelClassification.objects.all()


class FarmParcelDetailView(generics.RetrieveUpdateAPIView):
    """One parcel, and editing its own details (staff only). Its crops and machinery have their own endpoints."""
    queryset = FarmParcel.objects.all()
    serializer_class = FarmParcelSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    lookup_field = 'id'
    http_method_names = ['get', 'patch', 'head', 'options']


class FarmParcelCreateView(generics.CreateAPIView):
    serializer_class = FarmParcelSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def perform_create(self, serializer):
        serializer.save(farmer_id=self.kwargs['farmer_id'], created_by=self.request.user)


class FarmCropListCreateView(generics.ListCreateAPIView):
    serializer_class = FarmCropSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    pagination_class = None

    def get_queryset(self):
        return FarmCrop.objects.filter(farm_parcel_id=self.kwargs['parcel_id'])

    def perform_create(self, serializer):
        parcel = get_object_or_404(FarmParcel, pk=self.kwargs['parcel_id'])
        declared = sum((c.area_hectares for c in parcel.crops.all()), Decimal(0))
        message = area_rules.crop_area_problems(
            parcel.area_hectares, parcel.cropping_schedule, [serializer.validated_data['area_hectares']], declared)[0]
        if message:
            raise ValidationError({'area_hectares': [message]})
        if serializer.validated_data.get('is_main_crop'):
            FarmCrop.objects.filter(
                farm_parcel_id=self.kwargs['parcel_id'],
                is_main_crop=True,
            ).update(is_main_crop=False)
        serializer.save(farm_parcel_id=self.kwargs['parcel_id'])


class FarmCropDeleteView(generics.DestroyAPIView):
    queryset = FarmCrop.objects.all()
    serializer_class = FarmCropSerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    lookup_field = 'id'


class FarmMachineryListCreateView(generics.ListCreateAPIView):
    serializer_class = FarmMachinerySerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    pagination_class = None

    def get_queryset(self):
        return FarmMachinery.objects.filter(farm_parcel_id=self.kwargs['parcel_id'])

    def perform_create(self, serializer):
        serializer.save(farm_parcel_id=self.kwargs['parcel_id'])


class FarmerMachineryListCreateView(generics.ListCreateAPIView):
    """A farmer's own machinery (the profile's Machinery card). Staff only."""
    serializer_class = FarmerMachinerySerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    pagination_class = None

    def get_queryset(self):
        return FarmerMachinery.objects.filter(farmer_id=self.kwargs['farmer_id'])

    def perform_create(self, serializer):
        farmer = get_object_or_404(Farmer, pk=self.kwargs['farmer_id'])
        serializer.save(farmer=farmer)


class FarmerMachineryDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = FarmerMachinery.objects.all()
    serializer_class = FarmerMachinerySerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    http_method_names = ['get', 'patch', 'delete']
    lookup_field = 'id'


class FarmMachineryDeleteView(generics.DestroyAPIView):
    queryset = FarmMachinery.objects.all()
    serializer_class = FarmMachinerySerializer
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]
    lookup_field = 'id'


class FarmerDuplicateCheckView(APIView):
    """GET /api/farmers/check-duplicate/?first_name=&last_name=&birth_date="""
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def get(self, request):
        first_name = request.query_params.get('first_name', '').strip()
        last_name  = request.query_params.get('last_name',  '').strip()
        birth_date = request.query_params.get('birth_date', '').strip()

        if not first_name or not last_name:
            return Response({'duplicates': []})

        qs = Farmer.objects.filter(
            first_name__iexact=first_name,
            last_name__iexact=last_name,
        )
        if birth_date:
            qs = qs.filter(birthdate=birth_date)

        duplicates = [
            {'id': None, 'full_name': ELSEWHERE, 'barangay': '', 'rsbsa_number': '', 'birth_date': None, 'outside': True}
            if is_outside(request.user, f.barangay) else
            {
                'id': f.id,
                'full_name': f.full_name,
                'barangay': f.barangay,
                'rsbsa_number': f.rsbsa_number,
                'birth_date': str(f.birthdate) if f.birthdate else None,
            }
            for f in qs[:5]
        ]
        return Response({'duplicates': duplicates})


from core.pcic import PcicFormPhotoMixin  # noqa: E402


class FarmCropPcicFormView(PcicFormPhotoMixin, FarmCropDeleteView):
    """POST/DELETE the photo of a registered crop's PCIC insurance form (staff, same as the crop's other edits)."""


class FarmerHarvestComparisonView(FarmerListView):
    """How many of the farmers the list is showing (same filters) harvested MORE than estimated, less, or exactly the estimate:
    each farmer's total actual yield against their total estimate over their harvested crop records of ?year= (default this
    year, or "all"). Farmers with no harvested record that has both figures are counted as no_data."""

    def get_permissions(self):
        return [IsAuthenticated(), IsAdminOrEvaluator()]

    def get(self, request, *args, **kwargs):
        from django.db.models import Sum
        from django.utils import timezone
        from rest_framework.exceptions import ValidationError

        from production.dashboard_activity import classify_comparison, parse_comparison_year
        from production.models import CropMonitoringRecord

        try:
            year = parse_comparison_year(request.query_params.get('year'), timezone.localdate().year)
        except ValueError as exc:
            raise ValidationError(str(exc))
        people = self.get_queryset()
        ids = list(people.values_list('id', flat=True))
        records = CropMonitoringRecord.objects.filter(
            farmer_id__in=ids, status='Harvested', estimated_yield_kg__isnull=False, actual_yield_kg__isnull=False)
        if year is not None:
            records = records.filter(year=year)
        per_person = {
            row['farmer_id']: (float(row['est'] or 0), float(row['act'] or 0))
            for row in records.values('farmer_id').annotate(est=Sum('estimated_yield_kg'), act=Sum('actual_yield_kg'))
        }
        return Response({'year': year, **classify_comparison(per_person, len(ids))})
