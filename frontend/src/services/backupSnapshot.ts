import * as SQLite from 'expo-sqlite';

import { DOMAIN_TABLES, SCHEMA_V2 } from '../database/backupSchema';
import { databaseTask } from '../database/connection';
import { SCHEMA_V1 } from '../database/schema';

export type Snapshot = {
  schemaVersion: 2;
  tables: Record<string, Record<string, string | number | null>[]>;
};

export async function captureSnapshot(): Promise<{ snapshot: Snapshot; revision: number }> {
  return databaseTask(async (db) => {
    let result!: { snapshot: Snapshot; revision: number };
    await db.withTransactionAsync(async () => {
      const row = await db.getFirstAsync<{ revision: number }>('SELECT revision FROM backup_state WHERE id = 1');
      const tables: Snapshot['tables'] = {};
      for (const table of DOMAIN_TABLES) {
        tables[table] = await db.getAllAsync<Record<string, string | number | null>>(`SELECT * FROM ${table}`);
      }
      tables.configuracion = tables.configuracion.map((config) => ({
        id: config.id, moneda_codigo: config.moneda_codigo, respaldo_automatico: 0, ultimo_respaldo: null,
      }));
      result = { snapshot: { schemaVersion: 2, tables }, revision: row?.revision ?? 0 };
    });
    return result;
  });
}

export function parseSnapshot(raw: string): Snapshot {
  let data: Snapshot;
  try { data = JSON.parse(raw) as Snapshot; } catch { throw new Error('La instantánea del respaldo está dañada.'); }
  if (data?.schemaVersion !== 2 || !data.tables || Object.keys(data.tables).sort().join(',') !== [...DOMAIN_TABLES].sort().join(',')) {
    throw new Error('El respaldo contiene una versión o estructura incompatible.');
  }
  for (const table of DOMAIN_TABLES) {
    const rows = data.tables[table];
    if (!Array.isArray(rows) || rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
      throw new Error(`La tabla ${table} del respaldo está dañada.`);
    }
    for (const row of rows) {
      for (const [column, value] of Object.entries(row)) {
        if ((column === 'id' || column.endsWith('_id')) && table !== 'configuracion' &&
            (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))) {
          throw new Error(`El respaldo contiene identificadores inválidos en ${table}.`);
        }
      }
    }
  }
  if (data.tables.configuracion.length !== 1 || data.tables.configuracion[0].id !== 1) {
    throw new Error('La configuración del respaldo está dañada.');
  }
  return data;
}

export async function buildEncryptedRestoreDatabase(name: string, key: string, snapshot: Snapshot): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(name);
  try {
    const { applyDatabaseKey } = await import('../database/security');
    await applyDatabaseKey(db, key);
    await db.execAsync('PRAGMA foreign_keys = ON');
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V1);
      await db.execAsync(SCHEMA_V2);
      for (const table of DOMAIN_TABLES) {
        const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
        const allowed = columns.map((column) => column.name);
        for (const row of snapshot.tables[table]) {
          const keys = Object.keys(row);
          if (keys.length !== allowed.length || keys.some((key) => !allowed.includes(key)) ||
              Object.values(row).some((value) => value !== null && typeof value !== 'string' && (!Number.isSafeInteger(value)))) {
            throw new Error(`El respaldo contiene campos inválidos en ${table}.`);
          }
          const values = keys.map((key) => row[key]);
          await db.runAsync(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, values);
        }
      }
      await db.execAsync('PRAGMA user_version = 2');
    });
    if ((await db.getAllAsync('PRAGMA foreign_key_check')).length) throw new Error('El respaldo contiene relaciones inválidas.');
    for (const table of DOMAIN_TABLES) {
      const count = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
      if (count?.n !== snapshot.tables[table].length) throw new Error(`La cantidad de registros de ${table} no coincide.`);
    }
    for (const table of ['movimientos', 'movimientos_ahorro_general', 'movimientos_meta'] as const) {
      const expected = snapshot.tables[table].reduce((sum, row) => sum + Number(row.monto_centavos), 0);
      const actual = await db.getFirstAsync<{ total: number }>(`SELECT COALESCE(SUM(monto_centavos),0) AS total FROM ${table}`);
      if (!Number.isSafeInteger(expected) || actual?.total !== expected) throw new Error(`Los montos de ${table} no coinciden.`);
    }
    const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
    if (integrity?.integrity_check !== 'ok') throw new Error('El respaldo no superó la comprobación de integridad.');
    return db;
  } catch (error) {
    await db.closeAsync();
    await SQLite.deleteDatabaseAsync(name).catch(() => undefined);
    throw error;
  }
}
