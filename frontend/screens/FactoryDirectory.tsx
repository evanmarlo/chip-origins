
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store/store';
import { fetchFactories, Factory } from '../store/factorySlice';
import FactoryRating from './FactoryRating';

interface Props {
  onBack: () => void;
}

export default function FactoryDirectory({ onBack }: Props) {
  const dispatch = useDispatch<AppDispatch>();

  const [selectedFactory, setSelectedFactory] =
    useState<Factory | null>(null);

  const { factories, directoryLoading, directoryError } = useSelector(
    (state: RootState) => state.factory
  );

  useEffect(() => {
    dispatch(fetchFactories());
  }, [dispatch]);

  // Refresh factory ratings after a rating is submitted.
  const handleRatingSaved = () => {
    dispatch(fetchFactories());
  };

  // Display the selected factory's details and rating form.
  if (selectedFactory) {
    const factory =
      factories.find(
        (item) => item.plant_code === selectedFactory.plant_code
      ) ?? selectedFactory;

    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <TouchableOpacity
            onPress={() => setSelectedFactory(null)}
            style={styles.backButton}
          >
            <Text style={styles.backText}>
              ← Back to Factory Directory
            </Text>
          </TouchableOpacity>

          <Text style={styles.title}>Factory Details</Text>

          <View style={styles.factoryCard}>
            <Text style={styles.factoryName}>
              {factory.city}, {factory.state}
            </Text>

            <Text style={styles.detail}>
              Country: {factory.country}
            </Text>

            <Text style={styles.detail}>
              Plant Code: {factory.plant_code}
            </Text>

            <Text style={styles.detail}>
              Average Rating:{' '}
              {factory.average_rating === null
                ? 'Not rated yet'
                : `${factory.average_rating.toFixed(1)} / 5`}
            </Text>

            <Text style={styles.detail}>
              Total Ratings: {factory.rating_count}
            </Text>
          </View>

          <FactoryRating
            plantCode={factory.plant_code}
            factoryName={`${factory.city}, ${factory.state}`}
            onRatingSaved={handleRatingSaved}
          />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backText}>← Back to Home</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Factory Directory</Text>

        <Text style={styles.subtitle}>
          Explore the factories behind your favorite chips!
        </Text>

        {directoryLoading && (
          <ActivityIndicator size="large" color="#D62828" />
        )}

        {directoryError && (
          <View>
            <Text style={styles.error}>{directoryError}</Text>

            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => dispatch(fetchFactories())}
            >
              <Text style={styles.retryText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        )}

        {!directoryLoading && !directoryError && (
          <>
            <Text style={styles.count}>
              {factories.length} Factories
            </Text>

            {factories.map((factory) => (
              <TouchableOpacity
                key={factory.plant_code}
                style={styles.factoryCard}
                onPress={() => setSelectedFactory(factory)}
                activeOpacity={0.7}
              >
                <Text style={styles.factoryName}>
                  {factory.city}, {factory.state}
                </Text>

                <Text style={styles.detail}>
                  Country: {factory.country}
                </Text>

                <Text style={styles.detail}>
                  Plant Code: {factory.plant_code}
                </Text>

                <Text style={styles.detail}>
                  Average Rating:{' '}
                  {factory.average_rating === null
                    ? 'Not rated yet'
                    : `${factory.average_rating.toFixed(1)} / 5`}
                </Text>

                <Text style={styles.detail}>
                  Total Ratings: {factory.rating_count}
                </Text>

                <Text style={styles.viewDetails}>
                  View Details & Rate Factory →
                </Text>
              </TouchableOpacity>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8E7',
  },
  content: {
    padding: 24,
    paddingBottom: 50,
  },
  backButton: {
    marginBottom: 20,
  },
  backText: {
    color: '#D62828',
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#B22222',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 25,
  },
  count: {
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  factoryCard: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderRadius: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },
  factoryName: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  detail: {
    fontSize: 14,
    color: '#555',
    marginBottom: 5,
  },
  viewDetails: {
    color: '#D62828',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 12,
  },
  error: {
    color: '#D62828',
    textAlign: 'center',
    marginBottom: 15,
  },
  retryButton: {
    backgroundColor: '#D62828',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
});
