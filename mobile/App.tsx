import { useCallback, useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import StoreScreen, { type StoreScreenHandle } from './src/StoreScreen';
import { getPushToken, registerPushToken } from './src/push';
import { COLORS } from './src/config';

// Native tab bar; each tab is its own page of jivestreetwear.in.
const TABS = [
  { name: 'Home', path: '/', icon: 'home-outline' },
  { name: 'Shop', path: '/collections/all', icon: 'shirt-outline' },
  { name: 'Wishlist', path: '/wishlist', icon: 'heart-outline' },
  { name: 'Cart', path: '/cart', icon: 'bag-outline' },
  { name: 'Account', path: '/account', icon: 'person-outline' },
] as const;
type TabName = (typeof TABS)[number]['name'];

const Tab = createBottomTabNavigator();
const nav = createNavigationContainerRef<Record<TabName, undefined>>();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: COLORS.bg, card: COLORS.bar, border: COLORS.border, primary: COLORS.ink } };

export default function App() {
  const screens = useRef<Partial<Record<TabName, StoreScreenHandle | null>>>({});
  const [cartCount, setCartCount] = useState(0);
  const pushToken = useRef<string | null>(null);
  const linkedAuth = useRef<string>('');

  // Push: register once on launch, then again when the shopper signs in (to tie alerts to their account).
  useEffect(() => {
    getPushToken().then((t) => {
      pushToken.current = t;
      if (t) registerPushToken(t, linkedAuth.current || undefined);
    });
  }, []);
  const onSignIn = useCallback((auth: string) => {
    if (auth === linkedAuth.current) return;
    linkedAuth.current = auth;
    if (pushToken.current) registerPushToken(pushToken.current, auth);
  }, []);

  // Tapping a notification opens the store page it points to (data.url, e.g. "/products/some-tee").
  const openFromNotification = useCallback((url?: unknown) => {
    if (typeof url !== 'string' || !url.startsWith('/')) return;
    const tab: TabName = url.startsWith('/cart') ? 'Cart' : url.startsWith('/account') || url.startsWith('/order') ? 'Account' : 'Shop';
    if (nav.isReady()) nav.navigate(tab);
    setTimeout(() => screens.current[tab]?.goTo(url), 50);
  }, []);
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (lastResponse?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      openFromNotification(lastResponse.notification.request.content.data?.url);
    }
  }, [lastResponse, openFromNotification]);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }} edges={['top']}>
        <NavigationContainer ref={nav} theme={theme}>
          <Tab.Navigator
            screenOptions={{
              headerShown: false,
              tabBarActiveTintColor: COLORS.ink,
              tabBarInactiveTintColor: COLORS.muted,
              tabBarStyle: { backgroundColor: COLORS.bar, borderTopColor: COLORS.border },
              tabBarLabelStyle: { fontSize: 10, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
            }}
            screenListeners={({ route }) => ({
              tabPress: () => {
                Haptics.selectionAsync().catch(() => {});
                // Tapping the tab you're already on takes you back to that tab's first page.
                if (nav.getCurrentRoute()?.name === route.name) screens.current[route.name as TabName]?.goHome();
              },
              // Store owner only: press and hold the Account tab to open the admin sign-in.
              // Nothing is shown to customers; the site's own admin login and checks apply.
              tabLongPress: () => {
                if (route.name !== 'Account') return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                if (nav.isReady()) nav.navigate('Account');
                setTimeout(() => screens.current.Account?.goTo('/admin'), 50);
              },
            })}
          >
            {TABS.map((t) => (
              <Tab.Screen
                key={t.name}
                name={t.name}
                options={{
                  tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} color={color} size={size - 2} />,
                  tabBarBadge: t.name === 'Cart' && cartCount > 0 ? cartCount : undefined,
                  tabBarBadgeStyle: { backgroundColor: COLORS.ink, color: COLORS.bg, fontSize: 10 },
                }}
              >
                {() => (
                  <StoreScreen
                    ref={(r) => {
                      screens.current[t.name] = r;
                    }}
                    path={t.path}
                    onCartCount={setCartCount}
                    onSignIn={onSignIn}
                  />
                )}
              </Tab.Screen>
            ))}
          </Tab.Navigator>
        </NavigationContainer>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
