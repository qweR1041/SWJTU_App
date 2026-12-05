import { Ionicons } from '@expo/vector-icons';
import {
  createBottomTabNavigator,
  BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import {
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { CardScreen } from '../screens/CardScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { ScheduleScreen } from '../screens/ScheduleScreen';
import { WaterScreen } from '../screens/WaterScreen';
import { colors, radius } from '../theme';
import { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const tabConfig: Record<
  keyof TabParamList,
  { label: string; activeIcon: IconName; inactiveIcon: IconName }
> = {
  Home: {
    label: '首页',
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
  },
  Schedule: {
    label: '课表',
    activeIcon: 'calendar',
    inactiveIcon: 'calendar-outline',
  },
  Card: {
    label: '饭卡',
    activeIcon: 'card',
    inactiveIcon: 'card-outline',
  },
  Water: {
    label: '用水',
    activeIcon: 'water',
    inactiveIcon: 'water-outline',
  },
  Profile: {
    label: '我的',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
};

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.ink,
    border: colors.line,
    notification: colors.coral,
  },
};

export function AppNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.inkSoft,
          tabBarHideOnKeyboard: true,
          tabBarIcon: ({ focused, color }) => {
            const config = tabConfig[route.name];
            return (
              <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
                <Ionicons
                  color={focused ? colors.white : color}
                  name={focused ? config.activeIcon : config.inactiveIcon}
                  size={focused ? 20 : 21}
                />
              </View>
            );
          },
          tabBarStyle: styles.tabBar,
          tabBarItemStyle: styles.tabBarItem,
          tabBarLabelStyle: styles.tabLabel,
          tabBarLabel: tabConfig[route.name].label,
          sceneStyle: styles.scene,
        })}
      >
        <Tab.Screen name="Home" component={HomeScreen} />
        <Tab.Screen name="Schedule" component={ScheduleScreen} />
        <Tab.Screen name="Card" component={CardScreen} />
        <Tab.Screen name="Water" component={WaterScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: 76,
    paddingBottom: 9,
    paddingTop: 8,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
  },
  tabBarItem: {
    paddingVertical: 1,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  iconWrap: {
    alignItems: 'center',
    borderRadius: radius.pill,
    height: 30,
    justifyContent: 'center',
    width: 42,
  },
  iconWrapActive: {
    backgroundColor: colors.primary,
  },
  scene: {
    backgroundColor: colors.background,
  },
});
