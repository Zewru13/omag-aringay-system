"""Test data for the Focal Person barangay limit: the same set of records in an assigned barangay (Samara) and in another one (Alaska). Every name
on the outside carries OUTSIDE_MARK, so a test can tell whether anything of it slipped into an answer. Test code only."""
import itertools
from datetime import date

from django.contrib.auth import get_user_model

from accounts.models import UserLinkedRecord
from associations.models import (
    FarmersOrganization, FarmersOrganizationEquipment, FarmersOrganizationEquipmentLoan, FarmersOrganizationMember, FisherfolkOrganization,
    FisherfolkOrganizationEquipment, FisherfolkOrganizationMember, FisherfolkOrganizationOfficer, OrganizationOfficer,
)
from farmers.models import FarmCrop, Farmer, FarmerMachinery, FarmMachinery, FarmParcel
from fisheries.models import Fisherfolk, Pond

INSIDE, OUTSIDE = 'Samara', 'Alaska'
OUTSIDE_MARK = 'Zzoutside'
_N = itertools.count(1)
User = get_user_model()


def user(username, role, barangays=None):
    account = User.objects.create_user(username=username, password='pw', role=role, email=f'{username}@x.test', is_email_verified=True)
    if barangays is not None:
        account.barangays = barangays
        account.save(update_fields=['barangays'])
    return account


def citizen(record_type, record_id):
    account = user(f'scope-cit-{next(_N)}', 'CITIZEN')
    UserLinkedRecord.objects.create(user=account, record_type=record_type, record_id=record_id, is_active=True)
    return account


def side(barangay, mark):
    """One of each record that belongs to a barangay."""
    n = next(_N)
    farmer = Farmer.objects.create(rsbsa_number=f'01-33-02-014-{660000 + n:06d}', first_name=f'{mark}Farmer', last_name=f'{mark}Last{n}',
                                   barangay=barangay, birthdate=date(1980, 1, 1), gender='Male')
    fisher = Fisherfolk.objects.create(rsbsa_number=f'01-33-02-014-{670000 + n:06d}', first_name=f'{mark}Fisher', last_name=f'{mark}Last{n}',
                                       barangay=barangay, birthdate=date(1981, 1, 1), gender='Male', fisherfolk_type='Aquaculture')

    def org(model, kind, number):
        return model.objects.create(name=f'{mark} {kind} Cooperative {n}', barangay=barangay, registration_number=f'SC-{number}-{n}',
                                    date_organized=date(2020, 1, 1), date_registered=date(2020, 2, 1), registration_agency='SEC',
                                    contact_person=f'{mark} Contact', contact_number='09171234567')

    farm_org = org(FarmersOrganization, 'Farm', 'F')
    fish_org = org(FisherfolkOrganization, 'Fish', 'W')
    parcel = FarmParcel.objects.create(farmer=farmer, parcel_number=f'01-33-02-005-001-02-{n:03d}', area_hectares='5.00', land_ownership='Owner',
                                       barangay=barangay)
    made = {
        'farmer': farmer, 'fisher': fisher, 'farm_org': farm_org, 'fish_org': fish_org, 'parcel': parcel,
        'farm_crop': FarmCrop.objects.create(farm_parcel=parcel, crop_name='Other Vegetables', crop_name_other=f'{mark} Greens', area_hectares='1.00'),
        'parcel_machinery': FarmMachinery.objects.create(farm_parcel=parcel, machinery_type='Other', machinery_type_other=f'{mark} Pump', ownership='Borrowed'),
        'farmer_machinery': FarmerMachinery.objects.create(farmer=farmer, machinery_type='Other', machinery_type_other=f'{mark} Thresher', quantity=1, ownership='Borrowed'),
        'pond': Pond.objects.create(fisherfolk=fisher, name=f'{mark} Pond', barangay=barangay),
        'farm_member': FarmersOrganizationMember.objects.create(organization=farm_org, farmer=farmer, date_joined=date(2025, 1, 1), is_main=True),
        'fish_member': FisherfolkOrganizationMember.objects.create(organization=fish_org, fisherfolk=fisher, date_joined=date(2025, 1, 1), is_main=True),
        'farm_officer': OrganizationOfficer.objects.create(organization=farm_org, farmer=farmer, position='President', full_name=farmer.full_name, term_start_date=date(2025, 1, 1)),
        'farm_equipment': FarmersOrganizationEquipment.objects.create(organization=farm_org, equipment_name='Other', equipment_name_other=f'{mark} Tractor', quantity=2, condition='Good'),
        'fish_equipment': FisherfolkOrganizationEquipment.objects.create(organization=fish_org, equipment_name='Other', equipment_name_other=f'{mark} Boat', quantity=2, condition='Good'),
    }
    made['fish_officer'] = FisherfolkOrganizationOfficer.objects.create(
        organization=fish_org, member=made['fish_member'], position='President', full_name=fisher.full_name, term_start_date=date(2025, 1, 1))
    made['farm_loan'] = FarmersOrganizationEquipmentLoan.objects.create(
        equipment=made['farm_equipment'], member=farmer, quantity=1, origin='ORGANIZATION', status='BORROWED')
    return made


def two_barangays():
    """(Focal Person of INSIDE, records inside, records outside)."""
    return user(f'scope-focal-{next(_N)}', 'EVALUATOR', [INSIDE]), side(INSIDE, 'Inside'), side(OUTSIDE, OUTSIDE_MARK)
