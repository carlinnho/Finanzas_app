import { TransactionForm } from '../components/TransactionForm';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '../types/navigation';

export function IncomeScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Income'>>();
  return <TransactionForm kind="ingreso" movementId={route.params?.movementId} />;
}
