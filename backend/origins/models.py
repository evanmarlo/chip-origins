from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Factory(models.Model):
    """A Frito-Lay plant. Loaded from plant_codes.csv by `manage.py load_plants`."""

    plant_code = models.CharField(max_length=2, unique=True)
    city = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=50, blank=True)
    country = models.CharField(max_length=50, blank=True)

    class Meta:
        ordering = ['plant_code']

    @property
    def location(self):
        """Human-readable location, or '' when the plant's location is not yet known."""
        return ', '.join(p for p in (self.city, self.state, self.country) if p)

    def __str__(self):
        return f'{self.plant_code} - {self.location or "unknown location"}'


class Rating(models.Model):
    """One user's 1-5 rating of a factory. Averages are computed, not stored."""

    factory = models.ForeignKey(Factory, on_delete=models.CASCADE, related_name='ratings')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    score = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            # One rating per user per factory; changing your mind is a PUT.
            models.UniqueConstraint(fields=['user', 'factory'], name='one_rating_per_user_factory'),
        ]

    def __str__(self):
        return f'{self.factory.plant_code}: {self.score}'


class Scan(models.Model):
    """A code a user looked up (the "Past Scans" table)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
        related_name='scans',
    )
    factory = models.ForeignKey(Factory, on_delete=models.PROTECT, related_name='scans')
    raw_code = models.CharField(max_length=32)
    chip_type = models.CharField(max_length=100, blank=True)
    rating = models.PositiveSmallIntegerField(
        null=True, blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.raw_code
