import { DarkTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { BudgetScreen } from '../screens/BudgetScreen';
import { CategoriesScreen } from '../screens/CategoriesScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { ExpenseScreen } from '../screens/ExpenseScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { IncomeScreen } from '../screens/IncomeScreen';
import { SalaryScreen } from '../screens/SalaryScreen';
import { SavingsScreen } from '../screens/SavingsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { colors } from '../theme';
import type { RootStackParamList } from '../types/navigation';

const Stack = createNativeStackNavigator<RootStackParamList>();

// Keep every navigator surface on the dark palette so transitions never flash white.
const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    border: colors.outlineVariant,
    card: colors.background,
    notification: colors.expense,
    primary: colors.primary,
    text: colors.text,
  },
};

type AppNavigatorProps = { onLock: () => void };

export function AppNavigator({ onLock }: AppNavigatorProps) {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        initialRouteName="Dashboard"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="Dashboard" component={DashboardScreen} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="Budget" component={BudgetScreen} />
        <Stack.Screen name="Savings" component={SavingsScreen} />
        <Stack.Screen name="Expense" component={ExpenseScreen} />
        <Stack.Screen name="Income" component={IncomeScreen} />
        <Stack.Screen name="Salary" component={SalaryScreen} />
        <Stack.Screen name="Categories" component={CategoriesScreen} />
        <Stack.Screen name="Settings">
          {() => <SettingsScreen onLock={onLock} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}
