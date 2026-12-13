import { deleteSavingsOperation, listSavingsEntities, listSavingsOperations, persistSavingsEntity, persistSavingsOperation, setSavingsEntityActive } from '../repositories/savings';
import type { SavingsEntityInput, SavingsOperationInput } from '../types/finance';
import { isValidDate } from '../utils/dates';
import { parseAmountToCents } from '../utils/money';

export { listSavingsEntities, listSavingsOperations, deleteSavingsOperation, setSavingsEntityActive };

export function saveSavingsEntity(input: SavingsEntityInput, id?: string): Promise<string> {
  const name = input.name.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if (!name || name.length > 80) throw new Error('Ingresa un nombre de hasta 80 caracteres.');
  if (input.description.length > 500) throw new Error('La descripción no puede superar 500 caracteres.');
  if (!/^[a-z0-9-]{1,60}$/.test(input.icon) || !/^#[0-9A-Fa-f]{6}$/.test(input.color)) throw new Error('Icono o color inválido.');
  const targetCents = input.kind === 'meta' ? parseAmountToCents(input.target ?? '') : null;
  const targetDate = input.kind === 'meta' && input.targetDate?.trim() ? input.targetDate.trim() : null;
  if (targetDate && !isValidDate(targetDate)) throw new Error('Fecha objetivo inválida.');
  return persistSavingsEntity({ kind: input.kind, name, description: input.description.trim() || null,
    icon: input.icon, color: input.color, targetCents, targetDate }, id);
}

export function saveSavingsOperation(input: SavingsOperationInput, id?: string): Promise<string> {
  if (!isValidDate(input.date)) throw new Error('Ingresa una fecha válida en formato AAAA-MM-DD.');
  if (input.description.length > 500) throw new Error('La descripción no puede superar 500 caracteres.');
  return persistSavingsOperation({ kind: input.kind, entityId: input.entityId, type: input.type,
    amountCents: parseAmountToCents(input.amount), description: input.description.trim() || null,
    date: input.date }, id);
}

export function savingsProgress(balanceCents: number, targetCents: number): { remainingCents: number; percent: number; completed: boolean } {
  if (targetCents <= 0) throw new Error('Meta inválida.');
  return { remainingCents: Math.max(0, targetCents - balanceCents),
    percent: balanceCents / targetCents * 100, completed: balanceCents >= targetCents };
}

