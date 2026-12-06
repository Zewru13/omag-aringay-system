"""The saved list of report signers: readable by the roles that can open the reports. The Admin and the Focal Person add to it (a signer typed under
"Other" in the Reports Signatories window is saved here); only the Admin edits or deletes (Manage Signatories)."""
from django.db.models import Case, IntegerField, Value, When
from rest_framework import generics, serializers
from rest_framework.permissions import IsAuthenticated

from accounts.permissions import IsAdmin, IsAdminOrEvaluator
from core.uniqueness import UniqueNameMixin

from .models import Signatory

ROLE_ORDER = Case(
    *[When(role=value, then=Value(index)) for index, (value, _label) in enumerate(Signatory.ROLE_CHOICES)],
    output_field=IntegerField(),
)


class SignatorySerializer(UniqueNameMixin, serializers.ModelSerializer):
    unique_name_scope = ('role',)   # the same person may sign in more than one role
    # allow_blank is off and DRF trims whitespace, so a blank or whitespace-only name is a 400.
    name = serializers.CharField(max_length=150)
    position = serializers.CharField(max_length=150, required=False, allow_blank=True)

    class Meta:
        model = Signatory
        fields = ['id', 'name', 'position', 'role', 'is_active']


class SignatoryList(generics.ListCreateAPIView):
    """GET: the active signers (Admin and Evaluator; Admin may add ?all=1 for inactive ones too). POST: Admin and Evaluator."""

    serializer_class = SignatorySerializer
    pagination_class = None

    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def get_queryset(self):
        qs = Signatory.objects.annotate(role_order=ROLE_ORDER).order_by('role_order', 'name')
        wants_all = self.request.query_params.get('all') == '1' and self.request.user.role == 'ADMIN'
        return qs if wants_all else qs.filter(is_active=True)


class SignatoryDetail(generics.RetrieveUpdateDestroyAPIView):
    queryset = Signatory.objects.all()
    serializer_class = SignatorySerializer
    permission_classes = [IsAuthenticated, IsAdmin]
