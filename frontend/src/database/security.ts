import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { File } from 'expo-file-system';
import { sqliteFileUri, sqliteNativePath } from './databasePaths';

export const ENCRYPTED_DATABASE = 'mis-finanzas-secure.db';
export const LEGACY_DATABASE = 'mis-finanzas.db';
const MIGRATION_COPY = 'finance-migration-copy.db';
const LOCAL_KEY_NAME = 'finance.sqlcipher.key.v1';

export class MissingDatabaseKeyError extends Error {}

const dbFile = (name: string) => new File(sqliteFileUri(SQLite.defaultDatabaseDirectory, name));
const trace = (stage: string) => {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.info(`[database] ${stage}`);
};
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export async function getLocalDatabaseKey(): Promise<string> {
  const key = await SecureStore.getItemAsync(LOCAL_KEY_NAME);
  if (!key) throw new Error('Falta la clave local de la base cifrada.');
  return key;
}

export async function requireSQLCipher(db: SQLite.SQLiteDatabase): Promise<void> {
  const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
  if (!cipher?.cipher_version) throw new Error('SQLCipher no está disponible. Instala la development build de Android.');
}

export async function applyDatabaseKey(db: SQLite.SQLiteDatabase, key: string): Promise<void> {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('La clave local almacenada es inválida.');
  await requireSQLCipher(db);
  await db.execAsync(`PRAGMA key = "x'${key}'"`);
  // Reading sqlite_master forces SQLCipher to verify the key on an existing file.
  await db.getFirstAsync('SELECT count(*) AS count FROM sqlite_master');
  // SQLCipher returns no rows when every page HMAC is valid; rows describe errors.
  const errors = await db.getAllAsync('PRAGMA cipher_integrity_check');
  if (errors.length > 0) throw new Error('No se pudo verificar el cifrado de la base local.');
}

async function fingerprint(db: SQLite.SQLiteDatabase): Promise<string> {
  const tables = ['monedas','configuracion','categorias','movimientos','detalles_sueldo','descuentos_sueldo','presupuestos','presupuestos_gasto','ahorros_generales','movimientos_ahorro_general','metas_ahorro','movimientos_meta','presupuestos_ahorro_general','presupuestos_metas'];
  const values: unknown[] = [];
  for (const table of tables) {
    values.push(await db.getFirstAsync(`SELECT COUNT(*) AS n FROM ${table}`));
  }
  for (const table of ['movimientos','movimientos_ahorro_general','movimientos_meta']) {
    values.push(await db.getFirstAsync(`SELECT COALESCE(SUM(monto_centavos), 0) AS total FROM ${table}`));
  }
  values.push(await db.getFirstAsync('SELECT moneda_codigo FROM configuracion WHERE id = 1'));
  return JSON.stringify(values);
}

async function verifyEncryptedDatabase(db: SQLite.SQLiteDatabase, key: string): Promise<void> {
  await applyDatabaseKey(db, key);
  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (integrity?.integrity_check !== 'ok') throw new Error('La base cifrada no superó la comprobación de integridad.');
  if ((await db.getAllAsync('PRAGMA foreign_key_check')).length) throw new Error('La base cifrada contiene relaciones inválidas.');
}

export async function openProtectedDatabase(): Promise<SQLite.SQLiteDatabase> {
  trace('comprobando archivos de SQLite');
  const encryptedExists = dbFile(ENCRYPTED_DATABASE).exists;
  const legacyExists = dbFile(LEGACY_DATABASE).exists;
  trace(encryptedExists ? 'base cifrada detectada' : legacyExists ? 'base anterior detectada' : 'instalación sin base anterior');
  let key = await SecureStore.getItemAsync(LOCAL_KEY_NAME);
  if (encryptedExists && !key) {
    throw new MissingDatabaseKeyError('Existe una base cifrada sin su clave local. Recupera los datos desde un respaldo verificado.');
  }
  if (!key) {
    trace('creando clave local');
    key = hex(await Crypto.getRandomBytesAsync(32));
    await SecureStore.setItemAsync(LOCAL_KEY_NAME, key);
  }
  if (legacyExists) {
    trace('iniciando migración SQLCipher');
    const source = await SQLite.openDatabaseAsync(LEGACY_DATABASE);
    let destination: SQLite.SQLiteDatabase | null = null;
    let copy: SQLite.SQLiteDatabase | null = null;
    try {
      await requireSQLCipher(source);
      const oldVersion = await source.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      if (oldVersion?.user_version !== 1) throw new Error('La base anterior tiene una versión no compatible con la migración.');
      await source.execAsync('PRAGMA wal_checkpoint(FULL)');
      const before = await fingerprint(source);
      if (!encryptedExists) {
        copy = await SQLite.openDatabaseAsync(MIGRATION_COPY);
        await SQLite.backupDatabaseAsync({ sourceDatabase: source, destDatabase: copy });
        if (before !== await fingerprint(copy)) throw new Error('La copia temporal de migración no coincide con la base original.');
        await copy.closeAsync();
        copy = null;
        destination = await SQLite.openDatabaseAsync(ENCRYPTED_DATABASE);
        await applyDatabaseKey(destination, key);
        const copyPath = sqliteNativePath(dbFile(MIGRATION_COPY).uri).replace(/'/g, "''");
        await destination.execAsync(`ATTACH DATABASE '${copyPath}' AS plaintext KEY '';`);
        try {
          await destination.execAsync("SELECT sqlcipher_export('main', 'plaintext');");
        } finally {
          await destination.execAsync('DETACH DATABASE plaintext;');
        }
        await destination.execAsync('PRAGMA user_version = 1;');
      } else {
        destination = await SQLite.openDatabaseAsync(ENCRYPTED_DATABASE);
      }
      await verifyEncryptedDatabase(destination, key);
      if (before !== await fingerprint(destination)) throw new Error('Los datos de la base migrada no coinciden con la original.');
      await destination.closeAsync();
      destination = null;
      await source.closeAsync();
      // SQLite removes the main file and its WAL/SHM sidecars only after handles close.
      await SQLite.deleteDatabaseAsync(LEGACY_DATABASE);
      if (dbFile(MIGRATION_COPY).exists) await SQLite.deleteDatabaseAsync(MIGRATION_COPY);
      trace('migración SQLCipher validada');
    } catch (error) {
      await destination?.closeAsync().catch(() => undefined);
      await copy?.closeAsync().catch(() => undefined);
      await source.closeAsync().catch(() => undefined);
      throw error;
    }
  } else if (dbFile(MIGRATION_COPY).exists && encryptedExists) {
    await SQLite.deleteDatabaseAsync(MIGRATION_COPY);
  }
  const db = await SQLite.openDatabaseAsync(ENCRYPTED_DATABASE);
  try {
    trace('verificando base cifrada');
    await verifyEncryptedDatabase(db, key);
    trace('base cifrada lista');
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

export async function recoverInaccessibleDatabase(raw: string, recoveryKey: string): Promise<void> {
  if (await SecureStore.getItemAsync(LOCAL_KEY_NAME)) throw new Error('La clave local ya existe; no se requiere este flujo de recuperación.');
  if (!dbFile(ENCRYPTED_DATABASE).exists) throw new Error('No se encontró la base cifrada anterior.');
  const { decryptBackup } = await import('../services/backupCrypto');
  const { parseSnapshot, buildEncryptedRestoreDatabase } = await import('../services/backupSnapshot');
  const snapshot = parseSnapshot(await decryptBackup(raw, recoveryKey));
  const newKey = hex(await Crypto.getRandomBytesAsync(32));
  const suffix = Crypto.randomUUID();
  const tempName = `finance-recovered-${suffix}.db`;
  const oldName = `finance-unrecoverable-${suffix}.db`;
  const prepared = await buildEncryptedRestoreDatabase(tempName, newKey, snapshot);
  await prepared.closeAsync();
  const sidecars = ['', '-wal', '-shm'];
  const copied: string[] = [];
  let originalRemoved = false;
  try {
    for (const suffix of sidecars) {
      const original = dbFile(ENCRYPTED_DATABASE + suffix);
      if (original.exists) {
        await original.copy(dbFile(oldName + suffix));
        copied.push(suffix);
      }
    }
    await SQLite.deleteDatabaseAsync(ENCRYPTED_DATABASE);
    originalRemoved = true;
    await dbFile(tempName).move(dbFile(ENCRYPTED_DATABASE));
    const check = await SQLite.openDatabaseAsync(ENCRYPTED_DATABASE);
    try { await verifyEncryptedDatabase(check, newKey); }
    finally { await check.closeAsync(); }
    await SecureStore.setItemAsync(LOCAL_KEY_NAME, newKey);
    for (const suffix of copied) {
      try { dbFile(oldName + suffix).delete(); } catch { /* Encrypted quarantine can be cleaned later. */ }
    }
  } catch (error) {
    if (originalRemoved && !await SecureStore.getItemAsync(LOCAL_KEY_NAME)) {
      await SQLite.deleteDatabaseAsync(ENCRYPTED_DATABASE).catch(() => undefined);
      for (const suffix of copied) await dbFile(oldName + suffix).copy(dbFile(ENCRYPTED_DATABASE + suffix)).catch(() => undefined);
    }
    throw error;
  } finally {
    if (dbFile(tempName).exists) await SQLite.deleteDatabaseAsync(tempName).catch(() => undefined);
  }
}
