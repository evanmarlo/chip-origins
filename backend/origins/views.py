from django.contrib.auth import authenticate
from django.db.models import Avg, Count
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Factory, Rating, Scan
from .parsing import InvalidCode, parse_code
from .serializers import (FactorySerializer, LookupRequestSerializer, RatingSerializer,
                          RegisterSerializer, ScanSerializer)


def factories_with_ratings():
    return Factory.objects.annotate(
        average_rating=Avg('ratings__score'), rating_count=Count('ratings')
    )


class ScanView(APIView):
    """Scans are the resource: POST a bag code to create one, GET your history.

    Anonymous POST still returns the factory (200) but saves nothing; logged-in POST saves it (201).
    """

    def get_permissions(self):
        return [permissions.IsAuthenticated()] if self.request.method == 'GET' else []

    def get(self, request):
        scans = Scan.objects.filter(user=request.user).select_related('factory')
        return Response(ScanSerializer(scans, many=True).data)

    def post(self, request):
        ser = LookupRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            parsed = parse_code(ser.validated_data['code'])
        except InvalidCode as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        factory = factories_with_ratings().filter(plant_code=parsed.plant_code).first()
        if factory is None:
            # Never guess: an unknown plant is reported as unknown.
            return Response(
                {'error': 'Unknown plant code.', 'plant_code': parsed.plant_code},
                status=status.HTTP_404_NOT_FOUND,
            )
        saved = request.user.is_authenticated
        if saved:
            Scan.objects.create(
                user=request.user, factory=factory, raw_code=parsed.raw,
                chip_type=ser.validated_data.get('chip_type', ''),
            )
        return Response({
            'code': parsed.raw,
            'day_of_week': parsed.day_of_week,
            'day_of_year': parsed.day_of_year,
            'factory': FactorySerializer(factory).data,
        }, status=status.HTTP_201_CREATED if saved else status.HTTP_200_OK)


class FactoryListView(generics.ListAPIView):
    serializer_class = FactorySerializer
    pagination_class = None

    def get_queryset(self):
        return factories_with_ratings()


class RatingCreateView(generics.CreateAPIView):
    serializer_class = RatingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class RatingDetailView(generics.RetrieveUpdateAPIView):
    """Your own rating of one factory: GET it, PUT to change it."""

    serializer_class = RatingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return get_object_or_404(
            Rating, user=self.request.user, factory__plant_code=self.kwargs['plant_code'].upper()
        )


class RegisterView(APIView):
    def post(self, request):
        ser = RegisterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = ser.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response({'token': token.key}, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    def post(self, request):
        user = authenticate(
            username=request.data.get('username'), password=request.data.get('password')
        )
        if user is None:
            return Response({'error': 'Invalid credentials.'}, status=status.HTTP_400_BAD_REQUEST)
        token, _ = Token.objects.get_or_create(user=user)
        return Response({'token': token.key})
