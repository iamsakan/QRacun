import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setChangeListener } from './src/db';
import { Icon } from './src/icons';
import CustomerEditScreen from './src/screens/CustomerEditScreen';
import CustomersScreen from './src/screens/CustomersScreen';
import InvoiceDetailScreen from './src/screens/InvoiceDetailScreen';
import InvoiceEditScreen from './src/screens/InvoiceEditScreen';
import InvoicesScreen from './src/screens/InvoicesScreen';
import LoginScreen from './src/screens/LoginScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import StatsScreen from './src/screens/StatsScreen';
import { loadSyncState, requestSync, syncNow } from './src/sync';
import { colors, fonts } from './src/theme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// Barve in pisave za React Navigation (glave, ozadje, spodnja vrstica).
const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.card,
    text: colors.text,
    border: colors.border,
  },
  fonts: {
    regular: { fontFamily: fonts.regular, fontWeight: 'normal' },
    medium: { fontFamily: fonts.medium, fontWeight: 'normal' },
    bold: { fontFamily: fonts.bold, fontWeight: 'normal' },
    heavy: { fontFamily: fonts.extrabold, fontWeight: 'normal' },
  },
};

// Ikona zavihka; izbran zavihek ima ikono na svetli indigo »piluli«.
function tabIcon(name) {
  return function TabBarIcon({ color, focused }) {
    return (
      <View style={[styles.pill, focused && styles.pillActive]}>
        <Icon name={name} color={color} active={focused} />
      </View>
    );
  };
}

// Štirje glavni zasloni s spodnjo navigacijo.
function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerTitleAlign: 'left',
        headerTitleStyle: styles.tabTitle,
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: { borderTopColor: colors.border },
      }}
    >
      <Tab.Screen name="Racuni" component={InvoicesScreen} options={{ title: 'Računi', tabBarIcon: tabIcon('invoices') }} />
      <Tab.Screen name="Stranke" component={CustomersScreen} options={{ title: 'Stranke', tabBarIcon: tabIcon('customers') }} />
      <Tab.Screen name="Statistika" component={StatsScreen} options={{ title: 'Statistika', tabBarIcon: tabIcon('stats') }} />
      <Tab.Screen name="Nastavitve" component={SettingsScreen} options={{ title: 'Nastavitve', tabBarIcon: tabIcon('settings') }} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  // Sinhronizacija (8.4): ob zagonu, ko se aplikacija vrne v ospredje, in 2 s po vsaki spremembi.
  // Brez prijave syncNow ne naredi nič.
  useEffect(() => {
    setChangeListener(requestSync);
    loadSyncState().then(syncNow);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') syncNow();
    });
    return () => {
      setChangeListener(null);
      subscription.remove();
    };
  }, []);

  // Dokler se pisava ne naloži, ne prikažemo ničesar (traja delček sekunde).
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={navTheme}>
        <StatusBar style="dark" />
        {/* Zavihki so prvi zaslon; ostali zasloni se odprejo čez njih in imajo puščico nazaj. */}
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerShadowVisible: false,
            headerTintColor: colors.primary,
            headerTitleStyle: styles.stackTitle,
            headerBackButtonDisplayMode: 'minimal',
          }}
        >
          <Stack.Screen name="Zavihki" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="UrediRacun" component={InvoiceEditScreen} options={{ title: 'Nov račun' }} />
          <Stack.Screen name="Racun" component={InvoiceDetailScreen} options={{ title: 'Račun' }} />
          <Stack.Screen name="UrediStranko" component={CustomerEditScreen} options={{ title: 'Stranka' }} />
          <Stack.Screen name="Prijava" component={LoginScreen} options={{ title: 'Prijava' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  tabTitle: { fontFamily: fonts.extrabold, fontSize: 26, color: colors.text },
  stackTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  tabLabel: { fontFamily: fonts.semibold, fontSize: 11 },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillActive: { backgroundColor: colors.primarySoft },
});
