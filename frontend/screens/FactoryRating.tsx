
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
} from 'react-native';
import { useSelector } from 'react-redux';
import { RootState } from '../store/store';

interface Props {
  plantCode: string;
  factoryName: string;
  onRatingSaved?: () => void;
}

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://144.39.117.2:8000/api';

export default function FactoryRating({
  plantCode,
  factoryName,
  onRatingSaved,
}: Props) {
  const { token } = useSelector(
    (state: RootState) => state.auth
  );

  const [rating, setRating] = useState(0);
  const [existingRating, setExistingRating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  // Check whether the logged-in user already rated this factory.
  useEffect(() => {
    let active = true;

    const loadRating = async () => {
      setChecking(true);
      setRating(0);
      setExistingRating(false);

      if (!token) {
        setChecking(false);
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/ratings/${encodeURIComponent(plantCode)}/`,
          {
            headers: {
              Authorization: `Token ${token}`,
            },
          }
        );

        if (response.ok) {
          const data = await response.json();

          if (active) {
            setRating(data.score);
            setExistingRating(true);
          }
        } else if (response.status !== 404 && active) {
          Alert.alert(
            'Error',
            'Unable to check your existing rating.'
          );
        }
      } catch {
        if (active) {
          Alert.alert(
            'Connection Error',
            'Could not connect to the backend.'
          );
        }
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    };

    loadRating();

    return () => {
      active = false;
    };
  }, [plantCode, token]);

  const handleSubmit = async () => {
    if (!token) {
      Alert.alert(
        'Login Required',
        'Please log in before rating a factory.'
      );
      return;
    }

    if (rating < 1 || rating > 5 || loading || checking) {
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        existingRating
          ? `${API_BASE_URL}/ratings/${encodeURIComponent(plantCode)}/`
          : `${API_BASE_URL}/ratings/`,
        {
          method: existingRating ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Token ${token}`,
          },
          body: JSON.stringify({
            plant_code: plantCode,
            score: rating,
          }),
        }
      );

      if (!response.ok) {
        throw new Error('Unable to save rating.');
      }

      setExistingRating(true);

      Alert.alert(
        'Success!',
        'Your factory rating has been saved.'
      );

      onRatingSaved?.();
    } catch {
      Alert.alert(
        'Error',
        'Could not save your rating. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Rate This Factory</Text>
        <Text style={styles.message}>
          Log in or register to submit a factory rating.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Rate This Factory</Text>

      <Text style={styles.factoryName}>{factoryName}</Text>

      {checking ? (
        <ActivityIndicator color="#D62828" />
      ) : (
        <>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                onPress={() => setRating(star)}
                style={styles.starButton}
                accessibilityLabel={`Rate ${star} stars`}
              >
                <Text
                  style={[
                    styles.star,
                    star <= rating
                      ? styles.selectedStar
                      : styles.unselectedStar,
                  ]}
                >
                  ★
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.message}>
            {rating === 0
              ? 'Select a rating from 1 to 5 stars'
              : `${rating} out of 5 stars`}
          </Text>

          <TouchableOpacity
            style={[
              styles.submitButton,
              (rating === 0 || loading) && styles.disabledButton,
            ]}
            onPress={handleSubmit}
            disabled={rating === 0 || loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>
                {existingRating ? 'Update Rating' : 'Submit Rating'}
              </Text>
            )}
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#B22222',
    marginBottom: 12,
  },
  factoryName: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 12,
  },
  stars: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: 12,
  },
  starButton: {
    paddingHorizontal: 5,
  },
  star: {
    fontSize: 40,
  },
  selectedStar: {
    color: '#F4B400',
  },
  unselectedStar: {
    color: '#CCCCCC',
  },
  message: {
    textAlign: 'center',
    fontSize: 14,
    color: '#666666',
    marginBottom: 18,
  },
  submitButton: {
    backgroundColor: '#D62828',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
