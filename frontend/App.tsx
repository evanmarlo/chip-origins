
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { store, RootState, AppDispatch } from './store/store';
import { lookupFactory } from './store/factorySlice';
import { logoutUser } from './auth/authSlice';
import ScanWidget from './scanner/ScanWidget';
import FactoryDirectory from './screens/FactoryDirectory';
import AuthScreen from './screens/AuthScreen';
import FactoryRating from './screens/FactoryRating';

function ChipOriginsHome() {
  const [code, setCode] = useState('');
  const [showDirectory, setShowDirectory] = useState(false);
  const [showAuth, setShowAuth] = useState(false);

  const dispatch = useDispatch<AppDispatch>();

  const { result, loading, error } = useSelector(
    (state: RootState) => state.factory
  );

  const { token } = useSelector(
    (state: RootState) => state.auth
  );

  // Look up a manufacturing code entered manually.
  const handleLookup = () => {
    if (!code.trim() || loading) {
      return;
    }

    dispatch(lookupFactory(code.trim()));
  };

  // Look up a scanned code automatically.
  // Also put it in the text box so the user can correct it.
  const handleScannedCode = (scannedCode: string) => {
    setCode(scannedCode);
    dispatch(lookupFactory(scannedCode));
  };

  // Log out the currently authenticated user.
  const handleLogout = () => {
    dispatch(logoutUser());
  };

  // Refresh the factory information after a rating is saved.
  const handleRatingSaved = () => {
    if (result?.code) {
      dispatch(lookupFactory(result.code));
    }
  };

  // Display the Factory Directory.
  if (showDirectory) {
    return (
      <SafeAreaView style={styles.container}>
        <FactoryDirectory
          onBack={() => setShowDirectory(false)}
        />
      </SafeAreaView>
    );
  }

  // Display the Login / Registration screen.
  if (showAuth) {
    return (
      <SafeAreaView style={styles.container}>
        <AuthScreen onBack={() => setShowAuth(false)} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.logo}>🥔</Text>

        <Text style={styles.title}>Chip Origins</Text>

        <Text style={styles.subtitle}>
          Discover where your chips were made!
        </Text>

        {/* Authentication navigation */}
        {token ? (
          <View style={styles.authSection}>
            <Text style={styles.loggedInText}>
              ✓ You are logged in!
            </Text>

            <TouchableOpacity
              style={styles.directoryButton}
              onPress={handleLogout}
            >
              <Text style={styles.directoryButtonText}>
                Log Out
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.directoryButton}
            onPress={() => setShowAuth(true)}
          >
            <Text style={styles.directoryButtonText}>
              Login / Register
            </Text>
          </TouchableOpacity>
        )}

        {/* Factory Directory navigation button */}
        <TouchableOpacity
          style={styles.directoryButton}
          onPress={() => setShowDirectory(true)}
        >
          <Text style={styles.directoryButtonText}>
            View All Factories
          </Text>
        </TouchableOpacity>

        {/* Existing chip bag scanner */}
        <ScanWidget onCode={handleScannedCode} />

        {/* Manual manufacturing code lookup */}
        <View style={styles.card}>
          <Text style={styles.label}>
            Enter Manufacturing Code
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Example: 6462307xx"
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <TouchableOpacity
            style={[
              styles.button,
              loading && styles.disabledButton,
            ]}
            onPress={handleLookup}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                Find My Factory
              </Text>
            )}
          </TouchableOpacity>

          {error && (
            <Text style={styles.error}>{error}</Text>
          )}
        </View>

        {/* Factory lookup result */}
        {result && (
          <View style={styles.resultCard}>
            <Text style={styles.resultTitle}>
              Factory Found!
            </Text>

            <Text style={styles.factoryName}>
              {result.factory.city}, {result.factory.state}
            </Text>

            <Text style={styles.detail}>
              Country: {result.factory.country}
            </Text>

            <Text style={styles.detail}>
              Plant Code: {result.factory.plant_code}
            </Text>

            <Text style={styles.detail}>
              Average Rating:{' '}
              {result.factory.average_rating === null
                ? 'Not rated yet'
                : `${result.factory.average_rating.toFixed(1)} / 5`}
            </Text>

            <Text style={styles.detail}>
              Total Ratings: {result.factory.rating_count}
            </Text>

            {/* New 1–5 star rating component */}
            <FactoryRating
              plantCode={result.factory.plant_code}
              factoryName={`${result.factory.city}, ${result.factory.state}`}
              onRatingSaved={handleRatingSaved}
            />
          </View>
        )}

        <Text style={styles.footer}>
          Every chip has a story.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// Redux Provider wraps the entire application.
export default function App() {
  return (
    <Provider store={store}>
      <ChipOriginsHome />
    </Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8E7',
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  logo: {
    fontSize: 60,
    textAlign: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#B22222',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#555',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 35,
  },
  authSection: {
    marginBottom: 5,
  },
  loggedInText: {
    color: '#2E7D32',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 15,
  },
  directoryButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#D62828',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 20,
  },
  directoryButtonText: {
    color: '#D62828',
    fontSize: 16,
    fontWeight: 'bold',
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#D62828',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  error: {
    color: '#D62828',
    marginTop: 15,
    textAlign: 'center',
  },
  resultCard: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 16,
    marginTop: 20,
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  resultTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2E7D32',
    marginBottom: 10,
  },
  factoryName: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  detail: {
    fontSize: 15,
    color: '#555',
    marginBottom: 6,
  },
  footer: {
    textAlign: 'center',
    marginTop: 30,
    fontSize: 14,
    color: '#888',
  },
});
