import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const RECOVERY_KEY_NAME = 'finance.recovery.key.v1';
const KEY_PATTERN = /^[0-9a-f]{64}$/;

export type BackupEnvelope = {
  format: 'mis-finanzas-backup';
  version: 1;
  id: string;
  createdAt: string;
  schemaVersion: 2;
  appVersion: string;
  algorithm: 'AES-256-GCM';
  combined: string;
};

const metadata = (value: BackupEnvelope) => JSON.stringify([
  value.format, value.version, value.id, value.createdAt,
  value.schemaVersion, value.appVersion, value.algorithm,
]);

export async function hasRecoveryKey(): Promise<boolean> {
  return Boolean(await SecureStore.getItemAsync(RECOVERY_KEY_NAME));
}

export async function getRecoveryKey(): Promise<string | null> {
  return SecureStore.getItemAsync(RECOVERY_KEY_NAME);
}

export async function createRecoveryKey(): Promise<string> {
  if (await hasRecoveryKey()) throw new Error('Ya existe una clave de recuperación en este dispositivo.');
  const key = await Crypto.AESEncryptionKey.generate(256);
  const encoded = await key.encoded('hex');
  await SecureStore.setItemAsync(RECOVERY_KEY_NAME, encoded);
  return encoded;
}

export async function importRecoveryKey(value: string): Promise<void> {
  const normalized = value.replace(/[\s-]/g, '').toLowerCase();
  if (!KEY_PATTERN.test(normalized)) throw new Error('La clave de recuperación debe tener 64 caracteres hexadecimales.');
  await Crypto.AESEncryptionKey.import(normalized, 'hex');
  await SecureStore.setItemAsync(RECOVERY_KEY_NAME, normalized);
}

export async function encryptBackup(plaintext: string, recoveryKey: string): Promise<BackupEnvelope> {
  if (!KEY_PATTERN.test(recoveryKey)) throw new Error('La clave de recuperación no es válida.');
  const envelope: BackupEnvelope = {
    format: 'mis-finanzas-backup', version: 1, id: Crypto.randomUUID(),
    createdAt: new Date().toISOString(), schemaVersion: 2, appVersion: '1.0.0',
    algorithm: 'AES-256-GCM', combined: '',
  };
  const key = await Crypto.AESEncryptionKey.import(recoveryKey, 'hex');
  const sealed = await Crypto.aesEncryptAsync(new TextEncoder().encode(plaintext), key, {
    nonce: { length: 12 }, tagLength: 16,
    additionalData: new TextEncoder().encode(metadata(envelope)),
  });
  envelope.combined = await sealed.combined('base64');
  return envelope;
}

export async function decryptBackup(raw: string, recoveryKey: string): Promise<string> {
  if (!KEY_PATTERN.test(recoveryKey)) throw new Error('La clave de recuperación no es válida.');
  let value: BackupEnvelope;
  try { value = JSON.parse(raw) as BackupEnvelope; } catch { throw new Error('El archivo de respaldo no es válido.'); }
  if (value.format !== 'mis-finanzas-backup' || value.version !== 1 || value.schemaVersion !== 2 ||
      value.algorithm !== 'AES-256-GCM' || typeof value.combined !== 'string' ||
      typeof value.id !== 'string' || typeof value.createdAt !== 'string' || typeof value.appVersion !== 'string') {
    throw new Error('Formato o versión de respaldo incompatible.');
  }
  try {
    const key = await Crypto.AESEncryptionKey.import(recoveryKey, 'hex');
    const sealed = Crypto.AESSealedData.fromCombined(value.combined, { ivLength: 12, tagLength: 16 });
    const bytes = await Crypto.aesDecryptAsync(sealed, key, { additionalData: new TextEncoder().encode(metadata(value)) });
    return new TextDecoder().decode(bytes);
  } catch {
    throw new Error('No se pudo autenticar el respaldo. Comprueba la clave de recuperación y la integridad del archivo.');
  }
}
