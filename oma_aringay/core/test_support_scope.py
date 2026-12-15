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
    if role == 'EVALUATOR':
        # A Focal Person works with a sector only once the Admin assigns one; these tests are about barangays, so they monitor both.
        account.monitoring_sector = 'BOTH'
        account.save(update_fields=['monitoring_sector'])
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


def crop_side(x, mark, barangay):
    """The crop records of one side (`x` from side()), all dated in 2026."""
    from production.models import (
        BarangayCropSummary, CropActivityLog, CropDisasterReport, CropMonitoringRecord, CropRemark, CropType, DamageReport, FarmInputLog,
        HarvestRecord, LaborOperationLog, PestDiseaseReport, PlantingRecord,
    )
    crop_type, _ = CropType.objects.get_or_create(name='Scope Crop', defaults={'days_to_harvest': 100, 'planting_type': 'Seed'})
    planting = CropMonitoringRecord.objects.create(
        farmer=x['farmer'], farm_parcel=x['parcel'], crop_type=crop_type, season='Wet', year=2026, date_planted=date(2026, 5, 1),
        area_planted_ha='1.50', farm_location_barangay=barangay, variety_used=f'{mark} Variety', status='Planted')
    harvested = CropMonitoringRecord.objects.create(
        farmer=x['farmer'], farm_parcel=x['parcel'], crop_type=crop_type, season='Dry', year=2026, date_planted=date(2026, 1, 5),
        area_planted_ha='1.00', farm_location_barangay=barangay, status='Harvested')
    disaster = CropDisasterReport.objects.create(monitoring_record=planting, disaster_type='Typhoon', date_of_occurrence=date(2026, 7, 1), area_affected_ha='0.50')
    damage = DamageReport.objects.create(barangay=barangay, calamity_name=f'{mark} Storm', calamity_date=date(2026, 7, 1), season='Wet', year=2026)
    return {
        'planting': planting, 'harvested': harvested, 'disaster': disaster, 'damage': damage,
        'harvest': HarvestRecord.objects.create(monitoring_record=harvested, farm_parcel=x['parcel'], season='Dry', year=2026, crop_name=f'{mark} Crop',
                                                area_harvested_hectares='1.00', volume_kg='900'),
        'log': CropActivityLog.objects.create(monitoring_record=planting, activity_type='Weeding', date_of_activity=date(2026, 6, 1), notes=f'{mark} weeding'),
        'input': FarmInputLog.objects.create(monitoring_record=planting, input_type='Fertilizer', product_name=f'{mark} Fert', quantity='1', unit='bag', application_date=date(2026, 6, 2)),
        'labor': LaborOperationLog.objects.create(monitoring_record=planting, activity='Weeding', date=date(2026, 6, 3)),
        'pest': PestDiseaseReport.objects.create(monitoring_record=planting, report_date=date(2026, 6, 4), pest_disease_name=f'{mark} Bug', category='Pest', severity='Low'),
        'planting_record': PlantingRecord.objects.create(farm_parcel=x['parcel'], season='Wet', year=2026, crop_name=f'{mark} Crop', area_planted_hectares='1.00', date_planted=date(2026, 5, 1)),
        'summary': BarangayCropSummary.objects.create(barangay=barangay, crop_name='Palay (Rice)', season='Wet', year=2026),
        'remark': CropRemark.objects.create(crop_type=crop_type, monitoring_record=planting, remark_text=f'{mark} remark'),
    }


def fish_side(x, mark, barangay):
    """The fisheries and monitoring records of one side (`x` from side()), all dated in 2026."""
    from fisheries.models import (
        FisheriesActivityLog, FisheriesDisasterReport, FisheriesHarvestRecord, FishingTripLog, SpeciesCategory, SpeciesOption, StockingRecord,
        TripSpeciesEntry,
    )
    from monitoring.models import (
        AquacultureFeedingLog, AquacultureHealthLog, AquacultureProductionCycle, AquacultureProductionUnit, FarmVisit, FisheryInputLog,
    )
    fisher = x['fisher']
    category, _ = SpeciesCategory.objects.get_or_create(name='Scope Finfish')
    species, _ = SpeciesOption.objects.get_or_create(species_name='Scope Tilapia', defaults={
        'category': category, 'culture_environment': 'Freshwater', 'culture_duration_days': 120, 'default_survival_rate_pct': '80',
        'default_avg_body_weight_kg': '0.250'})

    def cycle(name):
        made = AquacultureProductionCycle.objects.create(fisherfolk=fisher, cycle_name=f'{mark} {name}', species_farmed=f'{mark} Fish',
                                                         culture_system='Fishpond', stocking_date=date(2026, 3, 1))
        unit = AquacultureProductionUnit.objects.create(production_cycle=made, unit_type='Pond', unit_number=1, size_sqm='100', fingerling_count=500)
        return made, unit

    def stock(made, **extra):
        return StockingRecord.objects.create(fisherfolk=fisher, production_cycle=made, species=species, culture_type='Pond', number_of_fingerlings=500,
                                             date_stocked=date(2026, 3, 1), season='Dry', year=2026, pond_location_barangay=barangay, **extra)

    open_cycle, unit = cycle('Open')
    done_cycle, _done_unit = cycle('Done')
    forced_cycle, _forced_unit = cycle('Forced')
    stocking, harvested, forced = stock(open_cycle), stock(done_cycle), stock(forced_cycle)
    harvest = FisheriesHarvestRecord.objects.create(stocking_record=harvested, harvest_date=date(2026, 7, 1), quantity_kg='90', is_final=True)
    harvested.refresh_from_db()
    Fisherfolk.objects.filter(pk=fisher.pk).update(fisherfolk_type='Capture')   # only a capture fisherfolk may have catch logs
    fisher.refresh_from_db()
    trip = FishingTripLog.objects.create(fisherfolk=fisher, trip_date=date(2026, 4, 2), fishing_ground=f'{mark} Ground', gear_used='Net', total_catch_kg='12')
    return {
        'cycle': open_cycle, 'unit': unit, 'stocking': stocking, 'harvested_stocking': harvested, 'harvest': harvest, 'trip': trip,
        'forced': FisheriesHarvestRecord.objects.create(stocking_record=forced, harvest_date=date(2026, 6, 1), quantity_kg='5', is_final=False,
                                                        force_harvest_reason='TYPHOON'),
        'entry': TripSpeciesEntry.objects.create(fishing_trip=trip, species_name=f'{mark} Catch', volume_kg='12'),
        'activity': FisheriesActivityLog.objects.create(stocking_record=stocking, activity=f'{mark} Cleaning', date_of_activity=date(2026, 4, 1)),
        'disaster': FisheriesDisasterReport.objects.create(stocking_record=stocking, disaster_type='Typhoon', date_of_occurrence=date(2026, 5, 1),
                                                           estimated_damage=f'{mark} damage'),
        'general_disaster': FisheriesDisasterReport.objects.create(fisherfolk=fisher, disaster_type='Flood', date_of_occurrence=date(2026, 5, 2),
                                                                   estimated_damage=f'{mark} nets'),
        'feeding': AquacultureFeedingLog.objects.create(production_cycle=open_cycle, feeding_date=date(2026, 4, 1), feed_type=f'{mark} Feed', quantity_kg='2'),
        'health': AquacultureHealthLog.objects.create(production_cycle=open_cycle, log_date=date(2026, 4, 2), observation=f'{mark} healthy'),
        'input': FisheryInputLog.objects.create(production_cycle=open_cycle, input_type='Feed', item_name=f'{mark} Sack', quantity='1', unit='bag',
                                                date_acquired=date(2026, 3, 1)),
        'visit': FarmVisit.objects.create(farmer=x['farmer'], visit_date=date(2026, 4, 3), purpose=f'{mark} visit'),
    }


def assistance_side(x, mark):
    """Assistance for one side's farmer and fisherfolk: one given to the person, one through their cooperative, one confirmed by it."""
    from interventions.models import (
        BeneficiaryConfirmationRequest, BeneficiaryRecord, FisherfolkBeneficiaryConfirmationRequest, FisherfolkBeneficiaryRecord,
    )
    made = {}
    for prefix, record, request_model, person, person_field, org in (
            ('crop', BeneficiaryRecord, BeneficiaryConfirmationRequest, x['farmer'], 'farmer', x['farm_org']),
            ('fish', FisherfolkBeneficiaryRecord, FisherfolkBeneficiaryConfirmationRequest, x['fisher'], 'fisherfolk', x['fish_org'])):
        shared = {person_field: person, 'assistance_type': 'Cash Assistance', 'source_agencies': [f'{mark} Agency'], 'quantity': '500', 'year': 2026}
        made[f'{prefix}_single'] = record.objects.create(date_given=date(2026, 3, 1), remarks=f'{mark} single', **shared)
        made[f'{prefix}_group'] = record.objects.create(date_given=date(2026, 3, 2), distributed_by_organization=org, **shared)
        request_model.objects.create(beneficiary_record=made[f'{prefix}_group'], submitted_by_organization=org, status='APPROVED')
    return made
