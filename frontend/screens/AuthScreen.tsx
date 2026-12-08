
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store/store';
import {
  loginUser,
  registerUser,
  clearAuthError,
} from '../auth/authSlice';

interface Props {
  onBack: () => void;
}

export default function AuthScreen({ onBack }: Props) {
  const dispatch = useDispatch<AppDispatch>();

  const { token, loading, error } = useSelector(
    (state: RootState) => state.auth
  );

  const [isRegistering, setIsRegistering] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = () => {
    if (!username.trim() || !password) {
      return;
    }

    if (isRegistering) {
      if (!email.trim()) {
        return;
      }

      dispatch(
        registerUser({
          username: username.trim(),
          email: email.trim(),
          password,
        })
      );
    } else {
      dispatch(
        loginUser({
          username: username.trim(),
          password,
        })
      );
    }
  };

  const toggleMode = () => {
    setIsRegistering(!isRegistering);
    dispatch(clearAuthError());
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.backText}>← Back to Home</Text>
        </TouchableOpacity>

        <Text style={styles.logo}>🥔</Text>
        <Text style={styles.title}>Chip Origins</Text>

        <Text style={styles.subtitle}>
          {isRegistering ? 'Create an Account' : 'Welcome Back!'}
        </Text>

        {token ? (
          <View style={styles.card}>
            <Text style={styles.successText}>
              You are successfully logged in!
            </Text>

            <TouchableOpacity
              style={styles.button}
              onPress={onBack}
            >
              <Text style={styles.buttonText}>
                Continue to Chip Origins
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.label}>Username</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
            />

            {isRegistering && (
              <>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter email"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </>
            )}

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
            />

            {error && (
              <Text style={styles.error}>{error}</Text>
            )}

            <TouchableOpacity
              style={[
                styles.button,
                loading && styles.disabledButton,
              ]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>
                  {isRegistering ? 'Create Account' : 'Log In'}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleMode}
              style={styles.toggleButton}
            >
              <Text style={styles.toggleText}>
                {isRegistering
                  ? 'Already have an account? Log In'
                  : "Don't have an account? Register"}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8E7',
  },
  content: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
  },
  backText: {
    color: '#D62828',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 25,
  },
  logo: {
    fontSize: 55,
    textAlign: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#B22222',
    textAlign: 'center',
    marginTop: 10,
  },
  subtitle: {
    fontSize: 18,
    color: '#555',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 30,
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
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    marginBottom: 18,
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
    marginBottom: 15,
    textAlign: 'center',
  },
  successText: {
    color: '#2E7D32',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  toggleButton: {
    marginTop: 20,
    alignItems: 'center',
  },
  toggleText: {
    color: '#D62828',
    fontSize: 15,
    fontWeight: '600',
  },
});
