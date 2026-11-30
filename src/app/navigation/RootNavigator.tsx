import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { SplashScreen } from '../../features/authentication/screens/SplashScreen';
import { WelcomeScreen } from '../../features/authentication/screens/WelcomeScreen';
import { useAppStore } from '../../store/appStore';
import { useAuthStore } from '../../store/authStore';
import { CameraScreen } from '../../features/receipts/screens/CameraScreen';
import { ReceiptFormScreen } from '../../features/receipts/screens/ReceiptFormScreen';
import { ReviewScreen } from '../../features/receipts/screens/ReviewScreen';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const isReady = useAppStore(s => s.isReady);
  const authStatus = useAuthStore(s => s.status);

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!isReady ? (
        <Stack.Screen name="Splash" component={SplashScreen} />
      ) : authStatus === 'signedIn' || authStatus === 'reauthRequired' ? (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen
            name="Camera"
            component={CameraScreen}
            options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'slide_from_bottom' }}
          />
          <Stack.Screen name="Review" component={ReviewScreen} options={{ gestureEnabled: false }} />
          <Stack.Screen name="ReceiptForm" component={ReceiptFormScreen} />
        </>
      ) : (
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
      )}
    </Stack.Navigator>
  );
}
