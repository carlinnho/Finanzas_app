import { TransactionForm } from '../components/TransactionForm';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../types/navigation';

export function ExpenseScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Expense'>>();
  return <TransactionForm kind="gasto" movementId={route.params?.movementId} />;
}
