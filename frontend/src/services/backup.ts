import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { File, Paths } from 'expo-file-system';

import { databaseTask } from '../database/connection';
import { getLocalDatabaseKey } from '../database/security';
import { buildEncryptedRestoreDatabase, captureSnapshot, parseSnapshot } from './backupSnapshot';
import { decryptBackup, encryptBackup, getRecoveryKey, importRecoveryKey } from './backupCrypto';
import { downloadDriveBackup, listDriveBackups, pruneDriveBackups, uploadDriveBackup } from './googleDrive';

const PENDING = new File(Paths.document, 'finance-pending-backup.enc');
const RECEIPT_KEY = 'finance.backup.receipt.v1';
let running: Promise<void> | null = null;

type Pending = { id: string; revision: number; raw: string };
type Receipt = { revision: number; at: string };

export async function getBackupState(): Promise<{ automatic: boolean; pending: boolean; lastSuccess: string | null }> {
  await reconcileReceipt();
  return databaseTask(async (db) => {
    const state = await db.getFirstAsync<{ revision: number; uploaded_revision: number; last_success: string | null }>('SELECT * FROM backup_state WHERE id = 1');
    const config = await db.getFirstAsync<{ respaldo_automatico: number }>('SELECT respaldo_automatico FROM configuracion WHERE id = 1');
    return { automatic: config?.respaldo_automatico === 1, pending: (state?.revision ?? 0) > (state?.uploaded_revision ?? 0), lastSuccess: state?.last_success ?? null };
  });
}

export async function setAutomaticBackup(enabled: boolean): Promise<void> {
  await databaseTask((db) => db.runAsync('UPDATE configuracion SET respaldo_automatico = ? WHERE id = 1', enabled ? 1 : 0).then(() => undefined));
}

async function readPending(): Promise<Pending | null> {
  if (!PENDING.exists) return null;
  try {
    const value = JSON.parse(await PENDING.text()) as Pending;
    if (typeof value.id === 'string' && Number.isSafeInteger(value.revision) && typeof value.raw === 'string') return value;
  } catch { /* A damaged staging file is replaced after the next unlock. */ }
  return null;
}

async function prepareBackup(force: boolean): Promise<Pending | null> {
  const state = await getBackupState();
  if (!force && !state.pending) return null;
  const key = await getRecoveryKey();
  if (!key) throw new Error('Configura primero la clave de recuperación.');
  const { snapshot, revision } = await captureSnapshot();
  const previous = await readPending();
  if (previous?.revision === revision) return previous;
  const envelope = await encryptBackup(JSON.stringify(snapshot), key);
  const pending = { id: envelope.id, revision, raw: JSON.stringify(envelope) };
  await PENDING.write(JSON.stringify(pending));
  return pending;
}

export async function reconcileReceipt(): Promise<void> {
  const raw = await SecureStore.getItemAsync(RECEIPT_KEY);
  if (!raw) return;
  let receipt: Receipt;
  try { receipt = JSON.parse(raw) as Receipt; } catch { return; }
  if (!Number.isSafeInteger(receipt.revision) || typeof receipt.at !== 'string') return;
  await databaseTask(async (db) => {
    await db.runAsync('UPDATE backup_state SET uploaded_revision = MAX(uploaded_revision, ?), last_success = ? WHERE id = 1', receipt.revision, receipt.at);
    await db.runAsync('UPDATE configuracion SET ultimo_respaldo = ? WHERE id = 1', receipt.at);
  });
  await SecureStore.deleteItemAsync(RECEIPT_KEY);
}

async function uploadPending(pending: Pending): Promise<void> {
  await uploadDriveBackup(pending.id, pending.raw);
  const receipt: Receipt = { revision: pending.revision, at: new Date().toISOString() };
  await SecureStore.setItemAsync(RECEIPT_KEY, JSON.stringify(receipt));
  if ((await readPending())?.id === pending.id) {
    try { PENDING.delete(); } catch { /* Receipt prevents loss of confirmed status. */ }
  }
  await pruneDriveBackups().catch(() => undefined);
}

export async function uploadPreparedInBackground(): Promise<boolean> {
  const pending = await readPending();
  if (!pending) return true;
  try { await uploadPending(pending); return true; } catch { return false; }
}

export async function backupNow(force = true): Promise<void> {
  if (running) return running;
  running = (async () => {
    const pending = await prepareBackup(force);
    if (!pending) return;
    await uploadPending(pending);
    await reconcileReceipt();
  })();
  try { await running; } finally { running = null; }
}

export async function restoreFromDrive(fileId: string, recoveryKey: string): Promise<void> {
  const available = await listDriveBackups();
  if (!available.some((item) => item.id === fileId)) throw new Error('El respaldo seleccionado ya no está disponible.');
  return restoreEncryptedBackup(await downloadDriveBackup(fileId), recoveryKey);
}

export async function restoreEncryptedBackup(raw: string, recoveryKey: string): Promise<void> {
  if (running) throw new Error('Espera a que termine el respaldo en curso.');
  running = (async () => {
    const snapshot = parseSnapshot(await decryptBackup(raw, recoveryKey));
    if (!await getRecoveryKey()) await importRecoveryKey(recoveryKey);
    const key = await getLocalDatabaseKey();
    const id = Date.now().toString(36);
    const restoredName = `finance-restore-${id}.db`;
    const rollbackName = `finance-rollback-${id}.db`;
    const restored = await buildEncryptedRestoreDatabase(restoredName, key, snapshot);
    let replacementStarted = false;
    let rollbackSafeToDelete = false;
    try {
      await databaseTask(async (live) => {
        const rollback = await SQLite.openDatabaseAsync(rollbackName);
        try {
          const { applyDatabaseKey } = await import('../database/security');
          await applyDatabaseKey(rollback, key);
          await SQLite.backupDatabaseAsync({ sourceDatabase: live, destDatabase: rollback });
          replacementStarted = true;
          await SQLite.backupDatabaseAsync({ sourceDatabase: restored, destDatabase: live });
          if ((await live.getAllAsync('PRAGMA foreign_key_check')).length) throw new Error('La base restaurada contiene relaciones inválidas.');
          const check = await live.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
          if (check?.integrity_check !== 'ok') throw new Error('La restauración no superó la comprobación de integridad.');
          // A restored older state is pending, but auto-upload stays off until explicit user action.
          await live.runAsync('UPDATE configuracion SET respaldo_automatico = 0, ultimo_respaldo = NULL WHERE id = 1');
          await live.runAsync('UPDATE backup_state SET revision = uploaded_revision + 1, last_success = NULL WHERE id = 1');
          rollbackSafeToDelete = true;
        } catch (error) {
          if (replacementStarted) {
            await SQLite.backupDatabaseAsync({ sourceDatabase: rollback, destDatabase: live });
            rollbackSafeToDelete = true;
          }
          throw error;
        } finally {
          await rollback.closeAsync();
        }
      });
    } finally {
      await restored.closeAsync();
      await SQLite.deleteDatabaseAsync(restoredName).catch(() => undefined);
      if (!rollbackSafeToDelete) {
        // Keep the encrypted rollback copy for manual recovery if replacement failed unexpectedly.
      } else {
        await SQLite.deleteDatabaseAsync(rollbackName).catch(() => undefined);
      }
      if (PENDING.exists) PENDING.delete();
    }
  })();
  try { await running; } finally { running = null; }
}

export async function validateDriveBackup(fileId: string, recoveryKey: string): Promise<void> {
  const available = await listDriveBackups();
  if (!available.some((item) => item.id === fileId)) throw new Error('El respaldo seleccionado ya no está disponible.');
  parseSnapshot(await decryptBackup(await downloadDriveBackup(fileId), recoveryKey));
}
