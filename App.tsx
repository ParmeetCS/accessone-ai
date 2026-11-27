import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { enableScreens } from 'react-native-screens';
import { Accessibility } from 'lucide-react-native';

import { ThemeProvider, useAppTheme } from './src/theme/ThemeContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { AuthScreen } from './src/screens/AuthScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { useUserStore } from './src/store/userStore';

enableScreens(true);

const Splash: React.FC<{ message: string }> = ({ message }) => {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.splash, { backgroundColor: colors.background }]} accessibilityLiveRegion="polite">
      <View style={[styles.logo, { backgroundColor: colors.primary }]}>
        <Accessibility size={34} color={colors.onPrimary} />
      </View>
      <Text style={[styles.title, { color: colors.text }]}>AccessOne AI</Text>
      <ActivityIndicator color={colors.primary} />
      <Text style={{ color: colors.textMuted }}>{message}</Text>
    </View>
  );
};

/**
 * Access gate: no guest mode.
 *   not signed in            -> AuthScreen
 *   signed in, no onboarding -> OnboardingScreen (disability, guardian, NGO, signed terms)
 *   fully onboarded          -> app, showing only the features for the user's disabilities
 */
const AppContent: React.FC = () => {
  const { isHighContrast } = useAppTheme();
  const initializeAuth = useUserStore((s) => s.initializeAuth);
  const isAuthReady = useUserStore((s) => s.isAuthReady);
  const isAuthenticated = useUserStore((s) => s.isAuthenticated);
  const profile = useUserStore((s) => s.profile);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  let content: React.ReactNode;
  if (!isAuthReady) content = <Splash message="Checking your session…" />;
  else if (!isAuthenticated) content = <AuthScreen />;
  else if (!profile) content = <Splash message="Loading your profile…" />;
  else if (!profile.onboarding_completed) content = <OnboardingScreen />;
  else
    content = (
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    );

  return (
    <>
      <StatusBar style={isHighContrast ? 'light' : 'dark'} />
      {content}
    </>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  logo: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700' },
});
