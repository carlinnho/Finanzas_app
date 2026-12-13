import * as SQLite from 'expo-sqlite';

import { SCHEMA_V1 } from './schema';
import { seedInitialData } from './seeds';
import { openProtectedDatabase } from './security';
import { SCHEMA_V2 } from './backupSchema';

const CURRENT_VERSION = 2;

let connection: SQLite.SQLiteDatabase | null = null;
let initialization: Promise<SQLite.SQLiteDatabase> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function trace(stage: string) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.info(`[database] ${stage}`);
}

async function assertForeignKeys(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys');
  if (row?.foreign_keys !== 1) {
    throw new Error('SQLite no activó las claves foráneas.');
  }
}

export function initializeDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!initialization) {
    let stage = 'apertura SQLCipher';
    initialization = (async () => {
      trace(stage);
      const db = connection ?? await openProtectedDatabase();
      connection = db;
      stage = 'configuración WAL y claves foráneas';
      trace(stage);
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await assertForeignKeys(db);
      const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      const version = row?.user_version ?? 0;
      if (version > CURRENT_VERSION) {
        throw new Error('La base de datos fue creada por una versión más reciente de la aplicación.');
      }
      if (version < 1) {
        stage = 'creación del esquema financiero';
        trace(stage);
        // One connection, one serialized transaction. Expo's exclusive transaction
        // opens another connection and does not inherit PRAGMA foreign_keys.
        await db.withTransactionAsync(async () => {
          await db.execAsync(SCHEMA_V1);
          await seedInitialData(db);
          await db.execAsync('PRAGMA user_version = 1');
        });
      }
      if (version < 2) {
        stage = 'migración de metadatos de respaldo';
        trace(stage);
        await db.withTransactionAsync(async () => {
          await db.execAsync(SCHEMA_V2);
          await db.execAsync('PRAGMA user_version = 2');
        });
      }
      stage = 'verificación de relaciones';
      trace(stage);
      await assertForeignKeys(db);
      const violations = await db.getAllAsync('PRAGMA foreign_key_check');
      if (violations.length) {
        throw new Error('Se detectaron relaciones inválidas en la base de datos.');
      }
      trace('inicialización completa');
      return db;
    })().catch((error: unknown) => {
      trace(`falló la inicialización en: ${stage}`);
      initialization = null;
      throw error;
    });
  }
  return initialization;
}

/** Serialize all access so withTransactionAsync cannot capture unrelated queries. */
export function databaseTask<T>(task: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  const result = queue.then(async () => task(await initializeDatabase()));
  queue = result.then(() => undefined, () => undefined);
  return result;
}

export function databaseTransaction<T>(task: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  return databaseTask(async (db) => {
    await assertForeignKeys(db);
    let value!: T;
    await db.withTransactionAsync(async () => {
      value = await task(db);
    });
    return value;
  });
}
