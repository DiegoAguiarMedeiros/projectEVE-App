import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinkingOptions, NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import {
  useHasDebts,
  useHasGoals,
  useProcessedIncomesMonth,
  useTotalIncomes,
  useUnreadNotificationsCount,
  useUser,
} from 'src/hooks/useApi';
import { useIncomeStore } from 'src/store/useIncomeStore';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import { Month, ProcessedIncomesMonthResponse } from 'src/types';
import { MonthYearPickerHeader } from 'src/components/MonthYearPickerHeader';
import { useToast } from 'src/components/Toast';
import { useRealtimeSync } from 'src/hooks/useRealtimeSync';
import { useOfflineSyncEngine } from 'src/offline/engine/SyncEngine';
import { OfflineSyncBanner } from 'src/offline/components/OfflineSyncBanner';
import { SyncConflictsScreen } from 'src/features/sync/screens/SyncConflictsScreen';
import { navigationRef } from 'src/navigation/navigationRef';

// Screens (Feature Modules)
import {
  ForgotPasswordScreen,
  RegistrationScreen,
  ResetPasswordScreen,
  SignInScreen,
  VerifyEmailScreen,
} from 'src/features/auth/screens/AuthScreens';
import {
  CompleteRegistrationScreen,
  SettingsScreen,
} from 'src/features/settings/screens/SettingsAndOnboarding';
import { DashboardScreen } from 'src/features/budget/screens/DashboardScreen';
import { EnvelopesScreen } from 'src/features/envelopes/screens/EnvelopesScreen';
import { ReallocationScreen } from 'src/features/envelopes/screens/ReallocationScreen';
import { ProcessedIncomesScreen } from 'src/features/incomes/screens/ProcessedIncomesScreen';
import { GoalsScreen } from 'src/features/goals/screens/GoalsScreen';
import { DebtsScreen } from 'src/features/debts/screens/DebtsScreen';
import { GroupsScreen } from 'src/features/groups/screens/GroupsScreen';
import { CardsScreen } from 'src/features/cards/screens/CardsScreen';
import { SideMenuDrawer, SideMenuItem } from 'src/navigation/SideMenuDrawer';
import { NotificationsScreen } from 'src/features/notifications/screens/NotificationsScreen';
import { ProfileScreen } from 'src/features/profile/screens/ProfileScreen';
import { getProfileAvatarSource } from 'src/features/profile/constants/avatars';

const AuthStack = createNativeStackNavigator();
const AppStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9._-]{8,512}$/;

const parseSafeToken = (value?: string): string => {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  return TOKEN_FORMAT_REGEX.test(trimmed) ? trimmed : '';
};

const linkingConfig: LinkingOptions<any> = {
  prefixes: [Linking.createURL('/'), 'projecteve://'],
  config: {
    screens: {
      SignIn: 'sign-in',
      Registration: 'register',
      ForgotPassword: 'forgot-password',
      ResetPassword: {
        path: 'reset-password',
        parse: {
          token: parseSafeToken,
        },
      },
      VerifyEmail: {
        path: 'verify-email',
        parse: {
          token: parseSafeToken,
        },
      },
    },
  },
};

function getLastProcessed(
  processed: ProcessedIncomesMonthResponse
): { lastProcessedYear: number; lastProcessedMonth: Month } | null {
  const years = Object.keys(processed)
    .map(Number)
    .filter(
      (y) =>
        !Number.isNaN(y) &&
        Array.isArray(processed[y]) &&
        processed[y].length > 0
    )
    .sort((a, b) => a - b);

  if (years.length === 0) {
    return null;
  }

  const lastYear = years[years.length - 1];
  const months = [...processed[lastYear]].sort((a, b) => a - b);
  const lastMonth = months[months.length - 1];
  if (!lastMonth) {
    return null;
  }
  return { lastProcessedYear: lastYear, lastProcessedMonth: lastMonth };
}

// ─── Top Bar for Authenticated Screens ────────────────────────────────────────

const MainHeaderBar: React.FC<{
  navigation: any;
  disableMonthPicker?: boolean;
}> = ({ navigation, disableMonthPicker }) => {
  const { colors } = useAppTheme();
  const { data: user } = useUser();
  const avatarSource = getProfileAvatarSource(user?.avatar);

  return (
    <View
      style={[
        styles.headerBar,
        {
          backgroundColor: colors.background.paper,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={styles.logoMini}>
        <View
          style={[
            styles.logoSquare,
            { backgroundColor: colors.primary.main },
          ]}
        >
          <Text style={styles.logoText}>EVE</Text>
        </View>
      </View>

      <MonthYearPickerHeader disabled={disableMonthPicker} />

      <View style={styles.rightActions}>
        <TouchableOpacity
          onPress={() => navigation.navigate('Profile')}
          style={styles.iconBtn}
        >
          {avatarSource ? (
            <Image
              source={avatarSource}
              style={[
                styles.headerAvatar,
                { borderColor: colors.primary.main },
              ]}
            />
          ) : (
            <MaterialIcons
              name="account-circle"
              size={28}
              color={colors.primary.main}
            />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

// ─── Main Bottom Tabs ─────────────────────────────────────────────────────────

const MainTabsNavigator: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [activeTabName, setActiveTabName] = useState('BudgetTab');
  const [menuOpen, setMenuOpen] = useState(false);

  const {
    month,
    year,
    hasMonthProcessed,
    setHasMonthProcessed,
    setNextMonthToProcess,
    setNextYearToProcess,
  } = useSelectedMonthYearStore();
  const setIncome = useIncomeStore((s) => s.setIncome);

  const { data: totalIncomes } = useTotalIncomes();
  const { data: processedIncomesMonths } = useProcessedIncomesMonth();
  const { data: unreadCount = 0 } = useUnreadNotificationsCount();
  const { hasDebts } = useHasDebts();
  const { hasGoals } = useHasGoals();

  useEffect(() => {
    if (totalIncomes?.total != null) {
      setIncome(totalIncomes.total);
    }
  }, [totalIncomes, setIncome]);

  useEffect(() => {
    if (processedIncomesMonths !== undefined) {
      const lastProcessed = getLastProcessed(processedIncomesMonths);
      const isSelectedMonthProcessed =
        lastProcessed !== null &&
        Array.isArray(processedIncomesMonths[year]) &&
        processedIncomesMonths[year].includes(month as Month);
      setHasMonthProcessed(isSelectedMonthProcessed);

      if (lastProcessed) {
        const { lastProcessedYear, lastProcessedMonth } = lastProcessed;
        if (lastProcessedMonth === 12) {
          setNextMonthToProcess(1);
          setNextYearToProcess(lastProcessedYear + 1);
          return;
        }
        setNextMonthToProcess((lastProcessedMonth + 1) as Month);
        setNextYearToProcess(lastProcessedYear);
      } else {
        const now = new Date();
        setNextMonthToProcess((now.getMonth() + 1) as Month);
        setNextYearToProcess(now.getFullYear());
      }
    }
  }, [
    processedIncomesMonths,
    month,
    year,
    setHasMonthProcessed,
    setNextMonthToProcess,
    setNextYearToProcess,
  ]);

  useEffect(() => {
    if (!hasMonthProcessed && activeTabName === 'EnvelopesTab') {
      navigation.navigate('MainTabs', { screen: 'BudgetTab' });
    }
  }, [hasMonthProcessed, activeTabName, navigation]);

  const EmptyMenuPlaceholder = () => null;

  const navigateTab = (tabName: string) => {
    navigation.navigate('MainTabs', { screen: tabName });
  };

  const sideMenuItems: SideMenuItem[] = [
    {
      key: 'BudgetTab',
      label: t('nav.budget'),
      icon: 'dashboard',
      onPress: () => navigateTab('BudgetTab'),
    },
    {
      key: 'EnvelopesTab',
      label: t('nav.envelopes'),
      icon: 'mail',
      locked: !hasMonthProcessed,
      onPress: () => {
        if (!hasMonthProcessed) {
          showToast(t('home.no_envelopes_month_not_processed'), 'warning');
          return;
        }
        navigateTab('EnvelopesTab');
      },
    },
    {
      key: 'CardsTab',
      label: t('nav.cards'),
      icon: 'credit-card',
      onPress: () => navigateTab('CardsTab'),
    },
    {
      key: 'IncomesTab',
      label: t('nav.incomes'),
      icon: 'attach-money',
      onPress: () => navigateTab('IncomesTab'),
    },
    ...(hasGoals
      ? [
          {
            key: 'GoalsTab',
            label: t('nav.goals'),
            icon: 'savings' as const,
            onPress: () => navigateTab('GoalsTab'),
          },
        ]
      : []),
    ...(hasDebts
      ? [
          {
            key: 'DebtsTab',
            label: t('nav.debts'),
            icon: 'account-balance' as const,
            onPress: () => navigateTab('DebtsTab'),
          },
        ]
      : []),
    {
      key: 'GroupsTab',
      label: t('nav.groups'),
      icon: 'groups',
      onPress: () => navigateTab('GroupsTab'),
    },
    {
      key: 'Notifications',
      label: t('notifications_panel.title'),
      icon: 'notifications-none',
      badge: unreadCount,
      onPress: () => navigation.navigate('Notifications'),
    },
    {
      key: 'SettingsTab',
      label: t('nav.settings'),
      icon: 'settings',
      onPress: () => navigateTab('SettingsTab'),
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background.default }}>
      <MainHeaderBar
        navigation={navigation}
        disableMonthPicker={activeTabName === 'SettingsTab'}
      />
      <OfflineSyncBanner />
      <Tab.Navigator
        screenListeners={{
          state: (e) => {
            const navState = e.data.state;
            const routeName = navState?.routes[navState.index]?.name;
            if (routeName) setActiveTabName(routeName);
          },
        }}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary.main,
          tabBarInactiveTintColor: colors.text.secondary,
          tabBarStyle: {
            backgroundColor: colors.background.paper,
            borderTopColor: colors.border,
            height: 60 + insets.bottom,
            paddingBottom: insets.bottom + 6,
            paddingTop: 6,
          },
          tabBarItemStyle: {
            paddingHorizontal: 1,
          },
          tabBarLabelStyle: {
            fontSize: 10,
            fontWeight: '700',
          },
        }}
      >
        <Tab.Screen
          name="BudgetTab"
          component={DashboardScreen}
          options={{
            tabBarLabel: t('nav.budget'),
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons name="pie-chart" size={size} color={color} />
            ),
          }}
        />

        <Tab.Screen
          name="EnvelopesTab"
          component={EnvelopesScreen}
          listeners={{
            tabPress: (e) => {
              if (!hasMonthProcessed) {
                e.preventDefault();
                showToast(t('home.no_envelopes_month_not_processed'), 'warning');
              }
            },
          }}
          options={{
            tabBarLabel: t('nav.envelopes'),
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons
                name={hasMonthProcessed ? 'mail' : 'lock'}
                size={size}
                color={hasMonthProcessed ? color : colors.error.main}
              />
            ),
          }}
        />

        <Tab.Screen
          name="IncomesTab"
          component={ProcessedIncomesScreen}
          options={{
            tabBarLabel: t('nav.incomes'),
            tabBarIcon: ({ color, size }) => (
              <MaterialIcons name="trending-up" size={size} color={color} />
            ),
          }}
        />

        <Tab.Screen
          name="MenuTab"
          component={EmptyMenuPlaceholder}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              setMenuOpen(true);
            },
          }}
          options={{
            tabBarLabel: t('nav.menu'),
            tabBarIcon: ({ color, size }) => (
              <View>
                <MaterialIcons name="menu" size={size} color={color} />
                {unreadCount > 0 && (
                  <View
                    style={[
                      styles.unreadBadge,
                      { backgroundColor: colors.error.main, top: -3, right: -7 },
                    ]}
                  >
                    <Text style={styles.unreadBadgeText}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </Text>
                  </View>
                )}
              </View>
            ),
          }}
        />

        <Tab.Screen
          name="CardsTab"
          component={CardsScreen}
          options={{
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />

        {hasGoals && (
          <Tab.Screen
            name="GoalsTab"
            component={GoalsScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: { display: 'none' },
            }}
          />
        )}

        {hasDebts && (
          <Tab.Screen
            name="DebtsTab"
            component={DebtsScreen}
            options={{
              tabBarButton: () => null,
              tabBarItemStyle: { display: 'none' },
            }}
          />
        )}

        <Tab.Screen
          name="GroupsTab"
          component={GroupsScreen}
          options={{
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />

        <Tab.Screen
          name="SettingsTab"
          component={SettingsScreen}
          options={{
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
      </Tab.Navigator>

      <SideMenuDrawer
        visible={menuOpen}
        activeKey={activeTabName}
        items={sideMenuItems}
        onClose={() => setMenuOpen(false)}
      />
    </View>
  );
};

// ─── Root Navigator (PrivateRoute & Onboarding Guard) ─────────────────────────

export const RootNavigator: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { data: user, isLoading, error } = useUser();

  const authenticatedUserId = user && !error ? user.id : undefined;
  useRealtimeSync(authenticatedUserId);
  useOfflineSyncEngine(authenticatedUserId);

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingScreen,
          { backgroundColor: colors.background.default },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary.main} />
      </View>
    );
  }

  const isAuthenticated = !!user && !error;

  return (
    <NavigationContainer ref={navigationRef} linking={linkingConfig}>
      {!isAuthenticated ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="SignIn" component={SignInScreen} />
          <AuthStack.Screen
            name="Registration"
            component={RegistrationScreen}
          />
          <AuthStack.Screen
            name="ForgotPassword"
            component={ForgotPasswordScreen}
          />
          <AuthStack.Screen
            name="ResetPassword"
            component={ResetPasswordScreen}
          />
          <AuthStack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
        </AuthStack.Navigator>
      ) : !user.isRegistrationComplete ? (
        <AppStack.Navigator screenOptions={{ headerShown: false }}>
          <AppStack.Screen
            name="CompleteRegistration"
            component={CompleteRegistrationScreen}
          />
        </AppStack.Navigator>
      ) : (
        <AppStack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: colors.background.paper },
            headerTintColor: colors.text.primary,
            headerTitleStyle: { fontWeight: '800' },
          }}
        >
          <AppStack.Screen
            name="MainTabs"
            component={MainTabsNavigator}
            options={{ headerShown: false }}
          />
          <AppStack.Screen
            name="Reallocation"
            component={ReallocationScreen}
            options={{ title: t('envelope.transfer.title') }}
          />
          <AppStack.Screen
            name="Notifications"
            component={NotificationsScreen}
            options={{ title: t('notifications_panel.title') }}
          />
          <AppStack.Screen
            name="Profile"
            component={ProfileScreen}
            options={{ title: t('profile.title') }}
          />
          <AppStack.Screen
            name="SyncConflicts"
            component={SyncConflictsScreen}
            options={{ title: t('sync.conflicts.title') }}
          />
        </AppStack.Navigator>
      )}
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  logoMini: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoSquare: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFF',
    fontWeight: '900',
    fontSize: 12,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    padding: 4,
    position: 'relative',
  },
  headerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  unreadBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },
});
