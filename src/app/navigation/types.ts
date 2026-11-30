import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Home: undefined;
  Receipts: undefined;
  Capture: undefined;
  Categories: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Splash: undefined;
  Welcome: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  Camera: undefined;
  Review: { itemId: string };
  ReceiptForm: { itemId: string };
};
