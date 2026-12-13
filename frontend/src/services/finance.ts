import { editCategory, insertCategory, setCategoryActive } from '../repositories/categories';
import { createMovement, updateMovement } from '../repositories/movements';
import { changeCurrency } from '../repositories/settings';
import type { CurrencyCode, MovementInput, MovementType } from '../types/finance';
import { isValidDate, isValidPeriod } from '../utils/dates';
import { parseAmountToCents } from '../utils/money';

function normalizeName(name: string): string {
  const normalized = name.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if (!normalized || normalized.length > 80) {
    throw new Error('El nombre debe tener entre 1 y 80 caracteres.');
  }
  return normalized;
}

function validateAppearance(icon: string, color: string) {
  if (!/^[a-z0-9-]{1,60}$/.test(icon)) throw new Error('Selecciona un icono válido.');
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) throw new Error('Selecciona un color válido.');
}

function validateMovement(input: MovementInput) {
  if (!input.categoryId) throw new Error('Selecciona una categoría.');
  if (!isValidDate(input.date)) throw new Error('Ingresa una fecha real en formato AAAA-MM-DD.');
  if (input.description.length > 500) throw new Error('La descripción no puede superar 500 caracteres.');
  return {
    categoryId: input.categoryId,
    type: input.type,
    amountCents: parseAmountToCents(input.amount),
    date: input.date,
    description: input.description.trim() || null,
  };
}

export function saveMovement(input: MovementInput, id?: string): Promise<string | void> {
  const validated = validateMovement(input);
  return id ? updateMovement(id, validated) : createMovement(validated);
}

export function saveCategory(input: { name: string; type: MovementType; icon: string; color: string }, id?: string): Promise<string | void> {
  const name = normalizeName(input.name);
  validateAppearance(input.icon, input.color);
  return id ? editCategory(id, { name, icon: input.icon, color: input.color })
    : insertCategory({ name, type: input.type, icon: input.icon, color: input.color });
}

export function setCategoryStatus(id: string, active: boolean): Promise<void> {
  return setCategoryActive(id, active);
}

export function saveCurrency(code: string): Promise<void> {
  if (code !== 'PEN' && code !== 'USD' && code !== 'EUR') throw new Error('Moneda no válida.');
  return changeCurrency(code as CurrencyCode);
}

export function validatePeriod(value: string): string {
  if (!isValidPeriod(value) || value === '9999-12') {
    throw new Error('Ingresa un periodo válido en formato AAAA-MM.');
  }
  return value;
}
