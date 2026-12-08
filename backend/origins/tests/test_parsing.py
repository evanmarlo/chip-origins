from datetime import date

from django.test import SimpleTestCase

from origins.parsing import InvalidCode, manufacture_date, parse_code


class ParseCodeTests(SimpleTestCase):
    def test_nine_char_code(self):
        p = parse_code('6462307xx')
        self.assertEqual((p.plant_code, p.day_of_week, p.day_of_year), ('46', 6, 307))

    def test_variety_pack_letter_plant_and_length(self):
        self.assertEqual(parse_code('2AG22100546').plant_code, 'AG')

    def test_normalizes_case_and_spaces(self):
        self.assertEqual(parse_code(' 646 2307-xx ').raw, '6462307XX')

    def test_too_short_or_junk(self):
        for bad in ('', '1', '12!'):
            with self.assertRaises(InvalidCode):
                parse_code(bad)

    def test_direct_two_character_plant_code(self):
        p = parse_code('46')
        self.assertEqual((p.plant_code, p.day_of_week, p.day_of_year), ('46', None, None))

    def test_date_matches_known_example(self):
        self.assertEqual(manufacture_date(parse_code('6462307xx'), 2024), date(2024, 11, 2))

    def test_date_rejects_weekday_mismatch(self):
        self.assertIsNone(manufacture_date(parse_code('6462307xx'), 2023))
