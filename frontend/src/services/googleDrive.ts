import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as SecureStore from 'expo-secure-store';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const ACCOUNT_KEY = 'finance.drive.account.v1';
const BASE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const PREFIX = 'mis-finanzas-v1-';

// Android identifies this native client by package name + signing SHA-1 in Google Cloud.
// A web client ID is only needed for ID tokens or server-side offline access.
GoogleSignin.configure({ scopes: [SCOPE], offlineAccess: false });

export type DriveAccount = { id: string; email: string };
export type DriveBackup = { id: string; name: string; size?: string; createdTime?: string; appProperties?: { format?: string; schema?: string } };

function normalizeAccount(user: { user: { id: string; email: string }; scopes: string[] }): DriveAccount {
  if (!user.scopes.includes(SCOPE)) throw new Error('Google no concedió el acceso a los datos privados de la aplicación en Drive.');
  return { id: user.user.id, email: user.user.email };
}

export async function linkedDriveAccount(): Promise<DriveAccount | null> {
  const saved = await SecureStore.getItemAsync(ACCOUNT_KEY);
  if (!saved) return null;
  try { return JSON.parse(saved) as DriveAccount; } catch { return null; }
}

export async function connectDrive(): Promise<DriveAccount | null> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  let response = await GoogleSignin.signIn();
  if (response.type === 'cancelled') return null;
  const previous = await linkedDriveAccount();
  if (previous && previous.id !== response.data.user.id) {
    await GoogleSignin.signOut();
    throw new Error('Esta instalación está vinculada a otra cuenta. Desvincúlala explícitamente antes de usar una cuenta diferente.');
  }
  if (!response.data.scopes.includes(SCOPE)) {
    const grant = await GoogleSignin.addScopes({ scopes: [SCOPE] });
    if (!grant || grant.type === 'cancelled') {
      await GoogleSignin.signOut().catch(() => null);
      return null;
    }
    response = grant;
  }
  const account = normalizeAccount(response.data);
  await SecureStore.setItemAsync(ACCOUNT_KEY, JSON.stringify(account));
  return account;
}

export async function disconnectDrive(): Promise<void> {
  await GoogleSignin.signOut().catch(() => null);
  await SecureStore.deleteItemAsync(ACCOUNT_KEY);
}

async function accessToken(): Promise<string> {
  const saved = await linkedDriveAccount();
  if (!saved) throw new Error('Vincula una cuenta de Google Drive.');
  const response = await GoogleSignin.signInSilently();
  if (response.type !== 'success') throw new Error('Google requiere autorización nuevamente. Abre Configuración y vincula Drive.');
  const current = normalizeAccount(response.data);
  if (current.id !== saved.id) throw new Error('La cuenta de Google cambió. Desvincula y vuelve a vincular Drive.');
  return (await GoogleSignin.getTokens()).accessToken;
}

async function driveRequest(url: string, init?: RequestInit): Promise<Response> {
  let token = await accessToken();
  let response = await fetch(url, { ...init, headers: { ...init?.headers, Authorization: `Bearer ${token}` } });
  if (response.status === 401) {
    await GoogleSignin.clearCachedAccessToken(token);
    token = await accessToken();
    response = await fetch(url, { ...init, headers: { ...init?.headers, Authorization: `Bearer ${token}` } });
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('Google Drive rechazó la autorización. Vuelve a vincular la cuenta.');
    throw new Error(`Google Drive no respondió correctamente (${response.status}).`);
  }
  return response;
}

export async function listDriveBackups(): Promise<DriveBackup[]> {
  const all: DriveBackup[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ spaces: 'appDataFolder', q: "trashed = false and name contains 'mis-finanzas-v1-'", fields: 'nextPageToken,files(id,name,size,createdTime,appProperties)', pageSize: '100' });
    if (pageToken) params.set('pageToken', pageToken);
    const body = await (await driveRequest(`${BASE}?${params}`)).json() as { files?: DriveBackup[]; nextPageToken?: string };
    all.push(...(body.files ?? []).filter((file) => file.name.startsWith(PREFIX) && file.appProperties?.format === '1'));
    pageToken = body.nextPageToken;
  } while (pageToken);
  return all.sort((a, b) => (b.createdTime ?? '').localeCompare(a.createdTime ?? ''));
}

export async function downloadDriveBackup(fileId: string): Promise<string> {
  if (!/^[\w-]+$/.test(fileId)) throw new Error('Identificador de respaldo inválido.');
  const metadata = await (await driveRequest(`${BASE}/${encodeURIComponent(fileId)}?fields=size`)).json() as { size?: string };
  if (Number(metadata.size ?? 0) > 25 * 1024 * 1024) throw new Error('El respaldo supera el límite de 25 MB.');
  const response = await driveRequest(`${BASE}/${encodeURIComponent(fileId)}?alt=media`);
  if (Number(response.headers?.get('content-length') ?? 0) > 25 * 1024 * 1024) throw new Error('El respaldo supera el límite de 25 MB.');
  const raw = await response.text();
  if (raw.length > 25 * 1024 * 1024) throw new Error('El respaldo supera el límite de 25 MB.');
  return raw;
}

export async function uploadDriveBackup(id: string, raw: string): Promise<DriveBackup> {
  if (raw.length > 25 * 1024 * 1024) throw new Error('El respaldo supera el límite de 25 MB.');
  const existing = (await listDriveBackups()).find((file) => file.name === `${PREFIX}${id}.json`);
  if (existing) {
    if (await downloadDriveBackup(existing.id) === raw) return existing;
    throw new Error('Ya existe una copia con el mismo identificador y contenido diferente.');
  }
  const boundary = `finance${id.replace(/-/g, '')}`;
  const metadata = { name: `${PREFIX}${id}.json`, parents: ['appDataFolder'], mimeType: 'application/json', appProperties: { format: '1', schema: '2' } };
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${raw}\r\n--${boundary}--`;
  const response = await driveRequest(`${UPLOAD}?uploadType=multipart&fields=id,name,size,createdTime,appProperties`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
  });
  const file = await response.json() as DriveBackup;
  if (!file.id || await downloadDriveBackup(file.id) !== raw) {
    throw new Error('No se pudo confirmar la integridad del respaldo subido a Drive.');
  }
  return file;
}

export async function pruneDriveBackups(): Promise<void> {
  const files = await listDriveBackups();
  for (const file of files.slice(5)) {
    await driveRequest(`${BASE}/${encodeURIComponent(file.id)}`, { method: 'DELETE' });
  }
}
