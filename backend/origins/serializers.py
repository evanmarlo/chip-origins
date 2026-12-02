from django.contrib.auth.models import User
from rest_framework import serializers

from .models import Factory, Rating, Scan


class FactorySerializer(serializers.ModelSerializer):
    location = serializers.CharField(read_only=True)
    average_rating = serializers.FloatField(read_only=True, allow_null=True)
    rating_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Factory
        fields = ['plant_code', 'city', 'state', 'country', 'location',
                  'average_rating', 'rating_count']


class RatingSerializer(serializers.ModelSerializer):
    plant_code = serializers.SlugRelatedField(
        source='factory', slug_field='plant_code', queryset=Factory.objects.all()
    )

    class Meta:
        model = Rating
        fields = ['plant_code', 'score', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at']

    def validate(self, attrs):
        # Only on create: a second POST for the same factory is a conflict, use PUT.
        request = self.context.get('request')
        if self.instance is None and request and Rating.objects.filter(
                user=request.user, factory=attrs['factory']).exists():
            raise serializers.ValidationError('You already rated this factory; use PUT to change it.')
        return attrs


class ScanSerializer(serializers.ModelSerializer):
    plant_code = serializers.CharField(source='factory.plant_code', read_only=True)
    location = serializers.CharField(source='factory.location', read_only=True)

    class Meta:
        model = Scan
        fields = ['id', 'raw_code', 'plant_code', 'location', 'chip_type', 'rating', 'created_at']


class LookupRequestSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=32)
    chip_type = serializers.CharField(max_length=100, required=False, allow_blank=True)


class RegisterSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['username', 'email', 'password']
        extra_kwargs = {'password': {'write_only': True, 'min_length': 8}}

    def validate_email(self, value):
        if value and User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('Email already registered.')
        return value

    def create(self, validated):
        return User.objects.create_user(**validated)  # hashes the password
