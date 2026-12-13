import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { View } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useDeviceAuthentication } from './src/hooks/useDeviceAuthentication';
import { DatabaseGate } from './src/components/DatabaseGate';
import { AppNavigator } from './src/navigation/AppNavigator';
import { LockScreen } from './src/screens/LockScreen';
import { colors } from './src/theme';

export default function App() {
  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync('finance-private');
    return () => { void ScreenCapture.allowScreenCaptureAsync('finance-private'); };
  }, []);
  const [fontsLoaded] = useFonts({
    Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
    Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  });

  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return <AuthenticatedApp />;
}

function AuthenticatedApp() {
  const { status, message, authenticate, lock } = useDeviceAuthentication();

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {status === 'unlocked' ? (
        <DatabaseGate><AppNavigator onLock={lock} /></DatabaseGate>
      ) : (
        <LockScreen status={status} message={message} onRetry={authenticate} />
      )}
    </SafeAreaProvider>
  );
}
