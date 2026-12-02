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
        r = self.client.post('/api/scans/', {'code': '6462307xx'})
        self.assertEqual(r.status_code, 200)  # not saved
        self.assertEqual(r.data['factory']['location'], 'Vancouver, WA, USA')
        self.assertEqual(Scan.objects.count(), 0)

    def test_lookup_unknown_plant_is_404(self):
        self.assertEqual(self.client.post('/api/scans/', {'code': '6992307xx'}).status_code, 404)

    def test_lookup_bad_code_is_400(self):
        self.assertEqual(self.client.post('/api/scans/', {'code': '1'}).status_code, 400)

    def test_lookup_saves_scan_when_logged_in(self):
        self.register()
        r = self.client.post('/api/scans/', {'code': '6462307xx', 'chip_type': "Lay's Classic"})
        self.assertEqual(r.status_code, 201)
        self.assertEqual(len(self.client.get('/api/scans/').data), 1)

    def test_scan_history_requires_login(self):
        self.assertEqual(self.client.get('/api/scans/').status_code, 401)

    def test_rating_requires_login_and_average(self):
        body = {'plant_code': '46', 'score': 4}
        self.assertEqual(self.client.post('/api/ratings/', body).status_code, 401)
        self.register()
        self.assertEqual(self.client.post('/api/ratings/', body).status_code, 201)
        self.assertEqual(self.client.post('/api/ratings/', {'plant_code': '46', 'score': 6}).status_code, 400)
        r = self.client.post('/api/scans/', {'code': '6462307xx'})
        self.assertEqual(r.data['factory']['average_rating'], 4.0)
        self.assertEqual(Rating.objects.count(), 1)

    def test_rating_one_per_factory_and_put_updates(self):
        self.register()
        self.client.post('/api/ratings/', {'plant_code': '46', 'score': 2})
        dup = self.client.post('/api/ratings/', {'plant_code': '46', 'score': 5})
        self.assertEqual(dup.status_code, 400)
        put = self.client.put('/api/ratings/46/', {'plant_code': '46', 'score': 5})
        self.assertEqual(put.status_code, 200)
        self.assertEqual(self.client.get('/api/ratings/46/').data['score'], 5)
        self.assertEqual(Rating.objects.count(), 1)

    def test_put_missing_rating_is_404(self):
        self.register()
        r = self.client.put('/api/ratings/46/', {'plant_code': '46', 'score': 3})
        self.assertEqual(r.status_code, 404)

    def test_login(self):
        self.register()
        self.client.credentials()
        ok = self.client.post('/api/auth/login/', {'username': 'u', 'password': 'pw-long-enough'})
        bad = self.client.post('/api/auth/login/', {'username': 'u', 'password': 'nope'})
        self.assertEqual((ok.status_code, bad.status_code), (200, 400))
