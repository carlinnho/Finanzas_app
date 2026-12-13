import type { CurrencyCode } from '../types/finance';

const SYMBOLS: Record<CurrencyCode, string> = { PEN: 'S/', USD: '$', EUR: '€' };

export function parseAmountToCents(input: string): number {
  const normalized = input.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Ingresa un monto positivo con máximo dos decimales.');
  }
  const [whole, decimals = ''] = normalized.split('.');
  const cents = BigInt(whole) * 100n + BigInt(decimals.padEnd(2, '0') || '0');
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('El monto debe ser mayor que cero y estar dentro del límite permitido.');
  }
  return Number(cents);
}

export function assertSafeCents(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('El total monetario supera el rango seguro.');
  }
  return value;
}

export function formatCents(value: number, currency: CurrencyCode): string {
  if (!Number.isSafeInteger(value)) throw new Error('Importe monetario inválido.');
  const negative = value < 0;
  const absolute = BigInt(Math.abs(value));
  const whole = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  return `${negative ? '- ' : ''}${SYMBOLS[currency]} ${whole}.${fraction}`;
}

export function amountToInput(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Importe monetario inválido.');
  const cents = BigInt(value);
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

export function currencySymbol(currency: CurrencyCode): string {
  return SYMBOLS[currency];
}

export function parsePercentToBasisPoints(input: string): number {
  const normalized = input.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Ingresa un porcentaje con máximo dos decimales.');
  const [whole, fractional = ''] = normalized.split('.');
  const value = BigInt(whole) * 100n + BigInt(fractional.padEnd(2, '0') || '0');
  if (value > 10000n) throw new Error('El porcentaje debe estar entre 0 y 100.');
  return Number(value);
}

export function basisPointsToInput(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 10000) throw new Error('Porcentaje inválido.');
  return `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`;
}

export function percentOfCents(cents: number, basisPoints: number): number {
  if (!Number.isSafeInteger(cents) || cents < 0 || !Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000) {
    throw new Error('Importe o porcentaje inválido.');
  }
  return assertSafeCents(Number((BigInt(cents) * BigInt(basisPoints) + 5000n) / 10000n));
}

export function safeCents(value: number): number {
  if (!Number.isSafeInteger(value)) throw new Error('El saldo supera el rango monetario seguro.');
  return value;
}
