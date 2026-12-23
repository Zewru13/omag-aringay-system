"""The dropdowns of the import templates: which columns have one, that every choice of a fixed column is one the import accepts, that the lists
follow Settings, and that a file filled from the dropdowns imports.

Run ONLY against an isolated test database (never the shared Supabase database)."""
import io

import openpyxl
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl.utils import column_index_from_string

from associations.models import FarmersOrganization, FisherfolkOrganization
from core.constants import BARANGAY_CHOICES
from core.import_templates import LISTS_SHEET
from core.models import RememberedChoice
from core.test_import_templates import TemplateSetup, _routes
from farmers import parcel_crop_records_import, parcel_import, parcel_machinery_import
from farmers.models import ParcelClassification
from farmers.rsbsa_import import normalize_barangay
from interventions.models import AssistanceAgency, AssistanceCustomType
from production.models import CropCategory, CropType, CropVariety, SeedSource

BARANGAYS = [value for value, _ in BARANGAY_CHOICES]
PARCELS = '/api/farmers/parcels/import/template/'
ALL_PARCELS = '/api/farmers/parcels/bulk-import/template/'
CROPS = '/api/farmers/parcel-crops/template/'
PLANTED = '/api/farmers/parcel-crop-records/template/'
MACHINERY = '/api/farmers/parcel-machinery/template/'
CROP_ASSISTANCE = '/api/interventions/beneficiaries/adhoc/import/template/'
FISH_ASSISTANCE = '/api/interventions/fisherfolk-beneficiaries/adhoc/import/template/'


class DropdownSetup(TemplateSetup):
    def workbook(self, url):
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200, f'{url}: {res.status_code}')
        return openpyxl.load_workbook(io.BytesIO(res.content))

    def dropdowns(self, book):
        """{heading: (values, strict, cells)} of the first sheet, read back from the file as Excel would."""
        sheet = book.worksheets[0]
        headings = {cell.column_letter: cell.value for cell in sheet[3] if cell.value}
        found = {}
        for rule in sheet.data_validations.dataValidation:
            if rule.formula1.startswith('OFFSET('):          # a list that follows another column: see dependent()
                letter = str(rule.sqref).split(':')[0].rstrip('0123456789')
                found[headings[letter]] = (None, bool(rule.showErrorMessage), str(rule.sqref))
                continue
            name, area = rule.formula1.split('!')
            self.assertEqual(name.strip("'"), LISTS_SHEET)
            first, last = area.replace('$', '').split(':')
            column = first.rstrip('0123456789')
            values = [book[LISTS_SHEET][f'{column}{n}'].value for n in range(1, int(last[len(column):]) + 1)]
            cells = str(rule.sqref)
            letter = cells.split(':')[0].rstrip('0123456789')
            found[headings[letter]] = (values, bool(rule.showErrorMessage), cells)
        return found


    def dependent(self, book, heading):
        """(formula, {parent value: its list}) of the list under `heading`, read from the hidden sheet as Excel would."""
        sheet, lists = book.worksheets[0], book[LISTS_SHEET]
        letters = {cell.value: cell.column_letter for cell in sheet[3] if cell.value}
        formula = next(r.formula1 for r in sheet.data_validations.dataValidation if str(r.sqref).startswith(f'{letters[heading]}5:'))
        first, last = formula.split("!$")[2].split('$')[0], formula.split(":$")[1].split('$')[0]
        choices = {}
        for index in range(column_index_from_string(first), column_index_from_string(last) + 1):
            column = [lists.cell(row=n, column=index).value for n in range(1, lists.max_row + 1)]
            choices[column[0]] = [value for value in column[1:] if value]
        return formula, choices


class DropdownTests(DropdownSetup):
    def test_the_variety_list_follows_the_crop_in_the_row(self):
        category, _ = CropCategory.objects.get_or_create(name='Test Category')
        for crop in ('Ampalaya', 'Zz Crop'):
            CropType.objects.get_or_create(name=crop, defaults={'days_to_harvest': 90, 'category': category})
        CropVariety.objects.create(name='Zz Gourd One', crop_type=CropType.objects.get(name='Ampalaya'))
        CropVariety.objects.create(name='Zz Variety', crop_type=CropType.objects.get(name='Zz Crop'))
        CropVariety.objects.create(name='Zz Retired', crop_type=CropType.objects.get(name='Zz Crop'), is_active=False)
        for url, crop_heading, heading in ((PLANTED, 'Crop', 'Variety'), (PARCELS, 'Crop Name', 'Variety Used'), (CROPS, 'Crop Name', 'Variety Used')):
            with self.subTest(url):
                book = self.workbook(url)
                formula, choices = self.dependent(book, heading)
                self.assertFalse(self.dropdowns(book)[heading][1])                  # another variety may be typed
                crop_letter = next(c.column_letter for c in book.worksheets[0][3] if c.value == crop_heading)
                self.assertIn(f'MATCH(${crop_letter}5,', formula)                    # the crop picked on the same row
                crops = self.dropdowns(book)[crop_heading][0]
                self.assertTrue(set(choices) <= set(crops), set(choices) - set(crops))
                if url == PLANTED:
                    self.assertEqual(choices['Zz Crop'], ['Zz Variety'])               # its own, and not the retired one
                    self.assertIn('Zz Gourd One', choices['Ampalaya'])
                    self.assertNotIn('Zz Variety', choices['Ampalaya'])
                else:
                    self.assertIn('Zz Gourd One', choices['Bitter Gourd (Ampalaya)'])   # matched by the name in the brackets

    def test_a_crop_without_varieties_gets_no_list_and_none_at_all_means_no_column(self):
        CropVariety.objects.all().delete()
        self.assertNotIn('Variety', self.dropdowns(self.workbook(PLANTED)))

    def test_the_parcel_templates_offer_the_24_barangays_and_the_other_fixed_answers(self):
        for url in (PARCELS, ALL_PARCELS):
            with self.subTest(url):
                lists = self.dropdowns(self.workbook(url))
                values, strict, cells = lists['Barangay']
                self.assertEqual((values, strict), (BARANGAYS, True))
                self.assertEqual(len(values), 24)
                self.assertTrue(cells.endswith('1004'))
                self.assertEqual(cells.split(':')[0].lstrip('ABCDEFGHIJKLMNOPQRSTUVWXYZ'), '5')       # row 4 is the sample
                self.assertEqual(lists['Land Ownership'][0], parcel_import.OWNERSHIPS)
                self.assertEqual(lists['Cropping Schedule'][0], parcel_import.CROPPING_SCHEDULES)
                self.assertEqual(lists['Main Crop (Yes/No)'][0:2], (['Yes', 'No'], True))
                self.assertEqual(lists['Seeds Unit'][0], parcel_import.SEED_UNITS)
                self.assertFalse(lists['Farm Type'][1])                 # another name may be typed
                self.assertFalse(lists['Crop Name'][1])

    def test_the_lists_sit_on_a_hidden_sheet_and_the_data_sheet_stays_first(self):
        book = self.workbook(PARCELS)
        self.assertEqual(book.sheetnames, ['Import', LISTS_SHEET])
        self.assertEqual(book.active.title, 'Import')
        self.assertEqual(book[LISTS_SHEET].sheet_state, 'hidden')

    def test_names_added_in_settings_are_in_the_next_download(self):
        ParcelClassification.objects.create(name='Zzz Classification')
        RememberedChoice.objects.create(kind='farm_type', name='Zzz Farm')
        AssistanceCustomType.objects.create(domain='crop', name='Zzz Help')
        AssistanceAgency.objects.create(name='Zzz Agency')
        parcels = self.dropdowns(self.workbook(PARCELS))
        self.assertIn('Zzz Classification', parcels['Classifications'][0])
        self.assertIn('Zzz Farm', parcels['Farm Type'][0])
        crop, fish = self.dropdowns(self.workbook(CROP_ASSISTANCE)), self.dropdowns(self.workbook(FISH_ASSISTANCE))
        self.assertIn('Zzz Help', crop['Assistance Type'][0])
        self.assertNotIn('Zzz Help', fish['Assistance Type'][0])            # a crop type only
        self.assertIn('Zzz Agency', crop['Source Agency'][0])
        self.assertEqual((crop['Assistance Type'][1], crop['Source Agency'][1], crop['Season'][:2]), (True, False, (['Dry', 'Wet'], True)))

    def test_the_registry_template_offers_the_barangays_and_accepts_what_an_export_pastes(self):
        book = self.workbook('/api/farmers/rsbsa-import/template/')
        self.assertEqual((book.sheetnames[0], book.active.title, book[LISTS_SHEET].sheet_state), ('RSBSA Registry', 'RSBSA Registry', 'hidden'))
        lists = self.dropdowns(book)
        self.assertEqual(set(lists), {'farmer_address_bgy', 'farmer_address_mun', 'farmer_address_prv', 'gender', 'farmer', 'farmworker', 'fisherfolk'})
        self.assertEqual(lists['farmer_address_bgy'][0], BARANGAYS)
        self.assertFalse(any(strict for _, strict, _ in lists.values()))          # pasted export spellings are never refused
        for name in lists['farmer_address_bgy'][0]:
            self.assertEqual(normalize_barangay(name), name)

    def test_no_template_of_the_system_is_left_without_dropdowns(self):
        """Every route that serves a template, found from the URLs themselves, so a template added later cannot be forgotten."""
        ids = {'farmers': self.farmers_org.id, 'fisherfolk': self.fisher_org.id}
        urls = []
        for route in _routes():
            if route.startswith('api/') and route.endswith('template/'):
                domain = 'fisherfolk' if '/fisherfolk/' in route else 'farmers'
                urls.append('/' + route.replace('<int:pk>', str(ids[domain])))
        self.assertGreaterEqual(len(urls), 18)
        for url in urls:
            with self.subTest(url):
                book = self.workbook(url)
                self.assertTrue(self.dropdowns(book), f'{url} has no dropdown')
                self.assertNotEqual(book.active.title, LISTS_SHEET)

    def test_every_other_template_has_its_dropdowns(self):
        o, f = self.farmers_org.id, self.fisher_org.id
        expected = {
            CROPS: {'Crop Name', 'Variety Used', 'Main Crop (Yes/No)', 'Seed Source', 'Seeds Unit'},
            PLANTED: {'Crop', 'Variety', 'Crop Status', 'Seed Source'},
            MACHINERY: {'Machinery Type', 'Ownership'},
            '/api/organizations/farmers/import/template/': {'Barangay', 'Registration Agency'},
            '/api/organizations/fisherfolk/import/template/': {'Barangay', 'Registration Agency'},
            f'/api/organizations/farmers/{o}/members/import/template/': {'Position'},
            f'/api/organizations/fisherfolk/{f}/members/import/template/': {'Position'},
            '/api/organizations/farmers/members/import/template/': {'Position'},
            f'/api/organizations/farmers/{o}/equipment/import/template/': {'Equipment', 'Condition'},
            f'/api/organizations/fisherfolk/{f}/equipment/import/template/': {'Equipment', 'Condition'},
            '/api/organizations/fisherfolk/equipment/import/template/': {'Equipment', 'Condition'},
        }
        for url, headings in expected.items():
            with self.subTest(url):
                self.assertEqual(set(self.dropdowns(self.workbook(url))), headings)
        farmers = self.dropdowns(self.workbook('/api/organizations/farmers/import/template/'))['Registration Agency'][0]
        fishers = self.dropdowns(self.workbook('/api/organizations/fisherfolk/import/template/'))['Registration Agency'][0]
        self.assertEqual(farmers, [c for c, _ in FarmersOrganization.REGISTRATION_AGENCY_CHOICES])
        self.assertEqual(fishers, [c for c, _ in FisherfolkOrganization.REGISTRATION_AGENCY_CHOICES])

    def test_the_import_accepts_every_choice_of_a_fixed_parcel_column(self):
        lists = self.dropdowns(self.workbook(PARCELS))
        base = {'Area (ha)': '1', 'Barangay': 'Alaska', 'Land Ownership': 'Owner'}
        for heading in ('Barangay', 'Land Ownership', 'Cropping Schedule'):
            for value in lists[heading][0]:
                with self.subTest(heading=heading, value=value):
                    cells = {**base, heading: value, 'Land Owner Name': 'Someone'}
                    parcel_import.parse_parcel_cells([cells.get(h, '') for h in parcel_import.PARCEL_COLUMNS])
        for heading in ('Seed Source', 'Seeds Unit', 'Main Crop (Yes/No)', 'Crop Name'):
            for value in lists[heading][0]:
                with self.subTest(heading=heading, value=value):
                    cells = {'Crop Name': 'Palay (Rice)', 'Crop Area (ha)': '1', 'Variety Used': 'x', heading: value}
                    parcel_import.parse_crop_cells([cells.get(h, '') for h in parcel_import.CROP_HEADERS])

    def test_the_import_accepts_every_choice_of_a_planted_crop_and_a_machine(self):
        lists = self.dropdowns(self.workbook(PLANTED))
        crops = {c.name.lower(): c for c in CropType.objects.filter(is_active=True)}
        seeds = {s.name.lower(): s.name for s in SeedSource.objects.filter(is_active=True)}
        self.assertTrue(lists['Crop'][0])
        for heading in ('Crop', 'Crop Status', 'Seed Source'):
            for value in lists[heading][0]:
                with self.subTest(heading=heading, value=value):
                    cells = {'Crop': lists['Crop'][0][0], 'Date Planted': '2026-01-15', 'Area Planted (ha)': '1', 'Variety': 'x', heading: value}
                    parcel_crop_records_import.parse_crop_record_cells(
                        [cells.get(h, '') for h in parcel_crop_records_import.CROP_RECORD_HEADERS], crops, seeds)
        machines = self.dropdowns(self.workbook(MACHINERY))
        for heading in ('Machinery Type', 'Ownership'):
            for value in machines[heading][0]:
                with self.subTest(heading=heading, value=value):
                    cells = {'Machinery Type': 'Hand Tractor', heading: value}
                    parcel_machinery_import.parse_machinery_cells([cells.get(h, '') for h in parcel_machinery_import.MACHINERY_HEADERS])

    def filled(self, url, row):
        """The downloaded file with `row` ({heading: value}) typed on row 5, as a person filling it in would."""
        book = self.workbook(url)
        sheet = book.worksheets[0]
        columns = {cell.value: cell.column for cell in sheet[3] if cell.value}
        for heading, value in row.items():
            sheet.cell(row=5, column=columns[heading], value=value)
        buffer = io.BytesIO()
        book.save(buffer)
        return SimpleUploadedFile('filled.xlsx', buffer.getvalue())

    def test_a_file_filled_from_the_dropdowns_imports(self):
        o, f, number = self.farmers_org.id, self.fisher_org.id, self.farmer.rsbsa_number
        cases = {
            'parcel': (PARCELS, f'/api/farmers/{self.farmer.id}/parcels/import/',
                       {'Area (ha)': '1.5', 'Barangay': BARANGAYS[-1], 'Land Ownership': 'Owner', 'Crop Name': 'Palay (Rice)', 'Crop Area (ha)': '1',
                        'Main Crop (Yes/No)': 'Yes'}),
            'assistance': (CROP_ASSISTANCE, '/api/interventions/beneficiaries/adhoc/import/',
                           {'Farmer RSBSA Number': number, 'Assistance Type': 'Seeds', 'Date Given (YYYY-MM-DD)': '2026-02-01', 'Season': 'Dry'}),
            'member': (f'/api/organizations/farmers/{o}/members/import/template/', f'/api/organizations/farmers/{o}/members/import/',
                       {'RSBSA Number': number, 'Position': 'Member', 'Date Joined (YYYY-MM-DD)': '2026-02-01'}),
            'equipment': (f'/api/organizations/fisherfolk/{f}/equipment/import/template/', f'/api/organizations/fisherfolk/{f}/equipment/import/',
                          {'Equipment': None, 'Quantity': '2', 'Condition': 'Good'}),
        }
        cases['equipment'][2]['Equipment'] = self.dropdowns(self.workbook(cases['equipment'][0]))['Equipment'][0][0]
        for name, (template_url, import_url, row) in cases.items():
            with self.subTest(name):
                res = self.client.post(import_url, {'file': self.filled(template_url, row), 'dry_run': 'true'}, format='multipart')
                self.assertEqual(res.status_code, 200, res.content[:400])
                rows = res.json()['rows']
                self.assertEqual([r['status'] for r in rows], ['ready'], rows)
