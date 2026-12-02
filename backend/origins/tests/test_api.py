from django.core.management import call_command
from rest_framework.test import APITestCase

from origins.models import Rating, Scan


class ApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('load_plants', verbosity=0)

    def register(self):
        r = self.client.post('/api/auth/register/', {
            'username': 'u', 'email': 'u@example.com', 'password': 'pw-long-enough'})
        self.assertEqual(r.status_code, 201)
        self.client.credentials(HTTP_AUTHORIZATION='Token ' + r.data['token'])

    def test_lookup_anonymous(self):
        r = self.client.post('/api/lookup/', {'code': '6462307xx'})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['factory']['location'], 'Vancouver, WA, USA')
        self.assertEqual(Scan.objects.count(), 0)

    def test_lookup_unknown_plant_is_404(self):
        self.assertEqual(self.client.post('/api/lookup/', {'code': '6992307xx'}).status_code, 404)

    def test_lookup_bad_code_is_400(self):
        self.assertEqual(self.client.post('/api/lookup/', {'code': '1'}).status_code, 400)

    def test_lookup_saves_scan_when_logged_in(self):
        self.register()
        self.client.post('/api/lookup/', {'code': '6462307xx', 'chip_type': "Lay's Classic"})
        r = self.client.get('/api/me/scans/')
        self.assertEqual(len(r.data['results'] if 'results' in r.data else r.data), 1)

    def test_rating_requires_login_and_average(self):
        body = {'plant_code': '46', 'score': 4}
        self.assertEqual(self.client.post('/api/ratings/', body).status_code, 401)
        self.register()
        self.assertEqual(self.client.post('/api/ratings/', body).status_code, 201)
        self.assertEqual(self.client.post('/api/ratings/', {'plant_code': '46', 'score': 6}).status_code, 400)
        r = self.client.post('/api/lookup/', {'code': '6462307xx'})
        self.assertEqual(r.data['factory']['average_rating'], 4.0)
        self.assertEqual(Rating.objects.count(), 1)

    def test_login(self):
        self.register()
        self.client.credentials()
        ok = self.client.post('/api/auth/login/', {'username': 'u', 'password': 'pw-long-enough'})
        bad = self.client.post('/api/auth/login/', {'username': 'u', 'password': 'nope'})
        self.assertEqual((ok.status_code, bad.status_code), (200, 400))
