import { databaseTask, databaseTransaction } from '../database/connection';
import type { CurrencyCode } from '../types/finance';

export function getCurrency(): Promise<CurrencyCode> {
  return databaseTask(async (db) => {
    const row = await db.getFirstAsync<{ moneda_codigo: CurrencyCode }>(
      'SELECT moneda_codigo FROM configuracion WHERE id = 1',
    );
    if (!row) throw new Error('La configuración de moneda no existe.');
    return row.moneda_codigo;
  });
}

export function changeCurrency(currency: CurrencyCode): Promise<void> {
  return databaseTransaction(async (db) => {
    const row = await db.getFirstAsync<{ moneda_codigo: CurrencyCode }>(
      'SELECT moneda_codigo FROM configuracion WHERE id = 1',
    );
    if (!row) throw new Error('La configuración de moneda no existe.');
    if (row.moneda_codigo === currency) return;
    const amounts = await db.getFirstAsync<{ registered: number }>(`
      SELECT (EXISTS(SELECT 1 FROM movimientos) OR EXISTS(SELECT 1 FROM presupuestos_gasto)
       OR EXISTS(SELECT 1 FROM presupuestos_ahorro_general) OR EXISTS(SELECT 1 FROM presupuestos_metas)
       OR EXISTS(SELECT 1 FROM movimientos_ahorro_general) OR EXISTS(SELECT 1 FROM movimientos_meta)
       OR EXISTS(SELECT 1 FROM metas_ahorro)) AS registered
    `);
    if (amounts?.registered) {
      throw new Error('No se puede cambiar la moneda porque ya existen importes registrados.');
    }
    await db.runAsync('UPDATE configuracion SET moneda_codigo = ? WHERE id = 1', [currency]);
  });
}

export function canChangeCurrency(): Promise<boolean> {
  return databaseTask(async (db) => {
    const amounts = await db.getFirstAsync<{ registered: number }>(`
      SELECT (EXISTS(SELECT 1 FROM movimientos) OR EXISTS(SELECT 1 FROM presupuestos_gasto)
       OR EXISTS(SELECT 1 FROM presupuestos_ahorro_general) OR EXISTS(SELECT 1 FROM presupuestos_metas)
       OR EXISTS(SELECT 1 FROM movimientos_ahorro_general) OR EXISTS(SELECT 1 FROM movimientos_meta)
       OR EXISTS(SELECT 1 FROM metas_ahorro)) AS registered
    `);
    return amounts?.registered === 0;
  });
}
