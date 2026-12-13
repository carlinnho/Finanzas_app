const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const crypto = require('node:crypto');
const ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');

const root = path.join(__dirname, '..');
function loadTs(file, mocks = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(`(function(require,module,exports){${code}\n})`, { TextEncoder, TextDecoder, Date, JSON, Uint8Array, Error, Object, Promise, URLSearchParams, fetch: mocks.__fetch ?? fetch }, { filename: file })(
    (name) => mocks[name] ?? require(name), { exports }, exports,
  );
  return exports;
}

test('la migración v2 registra cambios financieros y excluye el sello de respaldo', () => {
  const { SCHEMA_V1 } = loadTs('src/database/schema.ts');
  const { SCHEMA_V2, DOMAIN_TABLES } = loadTs('src/database/backupSchema.ts');
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA_V1);
  db.exec("INSERT INTO monedas VALUES ('PEN','Sol','S/'); INSERT INTO configuracion VALUES (1,'PEN',0,NULL);");
  db.exec(SCHEMA_V2);
  assert.equal(DOMAIN_TABLES.length, 14);
  assert.equal(db.prepare('SELECT revision FROM backup_state WHERE id=1').get().revision, 1);
  db.exec("UPDATE configuracion SET ultimo_respaldo='2026-12-09' WHERE id=1");
  assert.equal(db.prepare('SELECT revision FROM backup_state WHERE id=1').get().revision, 1);
  db.exec("UPDATE configuracion SET moneda_codigo='PEN' WHERE id=1");
  assert.equal(db.prepare('SELECT revision FROM backup_state WHERE id=1').get().revision, 1);
  db.exec("INSERT INTO categorias VALUES ('00000000-0000-4000-8000-000000000001','Sueldo','ingreso','cash','#16A34A','SUELDO',1,'2026-12-09','2026-12-09')");
  assert.equal(db.prepare('SELECT revision FROM backup_state WHERE id=1').get().revision, 2);
  db.exec("UPDATE categorias SET nombre='Salario' WHERE id='00000000-0000-4000-8000-000000000001'");
  assert.equal(db.prepare('SELECT revision FROM backup_state WHERE id=1').get().revision, 3);
  db.close();
});

test('rutas SQLite nativas se convierten a URI File sin prefijos duplicados', () => {
  const { sqliteFileUri, sqliteNativePath } = loadTs('src/database/databasePaths.ts');
  const native = '/data/user/0/com.misfinanzas.personal/files/SQLite';
  const uri = 'file:///data/user/0/com.misfinanzas.personal/files/SQLite';
  assert.equal(sqliteFileUri(native, 'mis-finanzas-secure.db'), `${uri}/mis-finanzas-secure.db`);
  assert.equal(sqliteFileUri(uri, 'mis-finanzas-secure.db'), `${uri}/mis-finanzas-secure.db`);
  assert.equal(sqliteNativePath(`${uri}/finance-migration-copy.db`), `${native}/finance-migration-copy.db`);
  assert.equal(sqliteFileUri('/data/user/0/app/files/SQLite/', 'test.db'), 'file:///data/user/0/app/files/SQLite/test.db');
  assert.equal(sqliteFileUri('/data/user/0/app name/files/SQLite', 'test.db'), 'file:///data/user/0/app%20name/files/SQLite/test.db');
  assert.equal(sqliteNativePath('file:///data/user/0/app%20name/files/SQLite/test.db'), '/data/user/0/app name/files/SQLite/test.db');
  assert.throws(() => sqliteFileUri('relative/SQLite', 'test.db'), /absoluta/);
  assert.throws(() => sqliteFileUri('', 'test.db'), /no está disponible/);
  assert.throws(() => sqliteFileUri(undefined, 'test.db'), /no está disponible/);
  assert.throws(() => sqliteFileUri(native, '../test.db'), /inválido/);
  assert.throws(() => sqliteFileUri('file://file:///data/app', 'test.db'), /absoluta/);
  const { requirePickedFileUri } = loadTs('src/utils/fileUris.ts');
  assert.equal(requirePickedFileUri('file:///data/user/0/app/cache/backup.json'), 'file:///data/user/0/app/cache/backup.json');
  assert.equal(requirePickedFileUri('content://provider/document/123'), 'content://provider/document/123');
  assert.throws(() => requirePickedFileUri('/data/user/0/app/cache/backup.json'), /URI/);
  assert.throws(() => requirePickedFileUri('backup.json'), /URI/);
  assert.throws(() => requirePickedFileUri(undefined), /URI/);
});

test('una instalación nueva abre SQLite cifrado con URI absoluta y sin cuenta Google', async () => {
  const paths = loadTs('src/database/databasePaths.ts');
  const seen = [];
  const db = {
    getFirstAsync: async (sql) => sql === 'PRAGMA cipher_version' ? { cipher_version: '4' }
      : sql === 'PRAGMA cipher_integrity_check' ? { ok: 'ok' }
      : { integrity_check: 'ok' },
    getAllAsync: async () => [], execAsync: async () => {}, closeAsync: async () => {},
  };
  class FileMock {
    constructor(uri) { seen.push(uri); assert.match(uri, /^file:\/\/\//); }
    get exists() { return false; }
  }
  const security = loadTs('src/database/security.ts', {
    'expo-crypto': { getRandomBytesAsync: async () => new Uint8Array(32) },
    'expo-secure-store': { getItemAsync: async () => null, setItemAsync: async () => {} },
    'expo-sqlite': { defaultDatabaseDirectory: '/data/user/0/com.misfinanzas.personal/files/SQLite', openDatabaseAsync: async (name) => { assert.equal(name, 'mis-finanzas-secure.db'); return db; } },
    'expo-file-system': { File: FileMock },
    './databasePaths': paths,
  });
  assert.equal(await security.openProtectedDatabase(), db);
  assert.equal(seen.length, 3);
  assert.ok(seen.every((uri) => uri.startsWith('file:///') && !uri.includes('file://file://')));
});

test('SQLCipher acepta integridad sin filas y rechaza una clave incorrecta', async () => {
  const security = loadTs('src/database/security.ts', {
    'expo-crypto': {}, 'expo-secure-store': {}, 'expo-sqlite': {},
    'expo-file-system': { File: class {} },
    './databasePaths': loadTs('src/database/databasePaths.ts'),
  });
  const key = 'a'.repeat(64);
  const valid = {
    getFirstAsync: async (sql) => sql === 'PRAGMA cipher_version' ? { cipher_version: '4' } : { count: 1 },
    getAllAsync: async () => [], execAsync: async () => {},
  };
  await security.applyDatabaseKey(valid, key);
  await assert.rejects(security.applyDatabaseKey({ ...valid, getFirstAsync: async (sql) => {
    if (sql === 'PRAGMA cipher_version') return { cipher_version: '4' };
    throw Error('file is not a database');
  } }, key), /file is not a database/);
  await assert.rejects(security.applyDatabaseKey({ ...valid, getAllAsync: async () => [{ cipher_integrity_check: 'HMAC error' }] }, key), /verificar el cifrado/);
});

test('Reintentar vuelve a abrir la base después de un error de ruta', async () => {
  let attempts = 0;
  const db = {
    execAsync: async () => {},
    getFirstAsync: async (sql) => sql === 'PRAGMA foreign_keys' ? { foreign_keys: 1 } : { user_version: 2 },
    getAllAsync: async () => [],
  };
  const connection = loadTs('src/database/connection.ts', {
    'expo-sqlite': {}, './schema': { SCHEMA_V1: '' }, './seeds': { seedInitialData: async () => {} },
    './backupSchema': { SCHEMA_V2: '' },
    './security': { openProtectedDatabase: async () => {
      attempts++;
      if (attempts === 1) throw Error('URL is not absolute');
      return db;
    } },
  });
  await assert.rejects(connection.initializeDatabase(), /URL is not absolute/);
  assert.equal(await connection.initializeDatabase(), db);
  assert.equal(attempts, 2);
});

function cryptoMock() {
  class Key {
    constructor(bytes) { this.value = bytes; }
    static async generate() { return new Key(crypto.randomBytes(32)); }
    static async import(hex) { return new Key(Buffer.from(hex, 'hex')); }
    async encoded() { return this.value.toString('hex'); }
  }
  class Sealed {
    constructor(combined) { this.value = combined; }
    static fromCombined(base64) { return new Sealed(Buffer.from(base64, 'base64')); }
    async combined() { return this.value.toString('base64'); }
  }
  return {
    randomUUID: crypto.randomUUID,
    AESEncryptionKey: Key,
    AESSealedData: Sealed,
    async aesEncryptAsync(plain, key, options) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key.value, iv);
      cipher.setAAD(Buffer.from(options.additionalData));
      const encrypted = Buffer.concat([cipher.update(Buffer.from(plain)), cipher.final()]);
      return new Sealed(Buffer.concat([iv, encrypted, cipher.getAuthTag()]));
    },
    async aesDecryptAsync(sealed, key, options) {
      const bytes = sealed.value;
      const decipher = crypto.createDecipheriv('aes-256-gcm', key.value, bytes.subarray(0, 12));
      decipher.setAAD(Buffer.from(options.additionalData));
      decipher.setAuthTag(bytes.subarray(-16));
      return Uint8Array.from(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]));
    },
  };
}

test('AES-GCM autentica contenido y metadatos; una clave equivocada falla', async () => {
  const secure = new Map();
  const service = loadTs('src/services/backupCrypto.ts', {
    'expo-crypto': cryptoMock(),
    'expo-secure-store': { getItemAsync: async (k) => secure.get(k) ?? null, setItemAsync: async (k,v) => secure.set(k,v) },
  });
  const key = await service.createRecoveryKey();
  const envelope = await service.encryptBackup('{"monto":12345}', key);
  assert.equal(await service.decryptBackup(JSON.stringify(envelope), key), '{"monto":12345}');
  await assert.rejects(service.decryptBackup(JSON.stringify(envelope), crypto.randomBytes(32).toString('hex')));
  await assert.rejects(service.decryptBackup(JSON.stringify({ ...envelope, createdAt: '2000-01-01' }), key));
  await assert.rejects(service.decryptBackup(JSON.stringify({ ...envelope, version: 99 }), key));
});

test('la instantánea rechaza versiones incompatibles e identificadores dañados', () => {
  const schema = loadTs('src/database/backupSchema.ts');
  const { parseSnapshot } = loadTs('src/services/backupSnapshot.ts', {
    'expo-sqlite': {},
    '../database/backupSchema': schema,
    '../database/connection': {},
    '../database/schema': {},
  });
  const tables = Object.fromEntries(schema.DOMAIN_TABLES.map((table) => [table, []]));
  tables.configuracion = [{ id: 1, moneda_codigo: 'PEN', respaldo_automatico: 0, ultimo_respaldo: null }];
  assert.equal(parseSnapshot(JSON.stringify({ schemaVersion: 2, tables })).tables.configuracion.length, 1);
  assert.throws(() => parseSnapshot(JSON.stringify({ schemaVersion: 3, tables })), /incompatible/);
  tables.movimientos = [{ id: 'corrupto' }];
  assert.throws(() => parseSnapshot(JSON.stringify({ schemaVersion: 2, tables })), /identificadores inválidos/);
});

test('una subida fallida conserva la copia cifrada y el reintento usa el mismo ID', async () => {
  const files = new Map();
  const secure = new Map();
  let uploaded = 0;
  let attempts = 0;
  const ids = [];
  class FileMock {
    constructor(_dir, name) { this.name = name; }
    get exists() { return files.has(this.name); }
    async text() { return files.get(this.name); }
    async write(value) { files.set(this.name, value); }
    delete() { files.delete(this.name); }
  }
  const db = {
    getFirstAsync: async (sql) => sql.includes('backup_state')
      ? { revision: 5, uploaded_revision: uploaded, last_success: null }
      : { respaldo_automatico: 1 },
    runAsync: async (sql, ...params) => { if (sql.includes('backup_state')) uploaded = params[0]; },
  };
  const service = loadTs('src/services/backup.ts', {
    'expo-sqlite': {},
    'expo-secure-store': { getItemAsync: async (k) => secure.get(k) ?? null, setItemAsync: async (k,v) => secure.set(k,v), deleteItemAsync: async (k) => secure.delete(k) },
    'expo-file-system': { File: FileMock, Paths: { document: 'private' } },
    '../database/connection': { databaseTask: async (task) => task(db) },
    '../database/security': {},
    './backupSnapshot': { captureSnapshot: async () => ({ snapshot: { schemaVersion: 2, tables: {} }, revision: 5 }) },
    './backupCrypto': { getRecoveryKey: async () => 'a'.repeat(64), encryptBackup: async () => ({ id: 'same-id', combined: 'ciphertext' }) },
    './googleDrive': {
      uploadDriveBackup: async (id) => { ids.push(id); attempts++; if (attempts === 1) throw Error('sin conexión'); },
      pruneDriveBackups: async () => {},
    },
  });
  await assert.rejects(service.backupNow(), /sin conexión/);
  assert.equal(uploaded, 0);
  assert.equal(files.size, 1);
  await service.backupNow();
  assert.deepEqual(ids, ['same-id', 'same-id']);
  assert.equal(uploaded, 5);
  assert.equal(files.size, 0);
});

test('un respaldo ya presente en Drive se confirma sin crear otra copia', async () => {
  let posts = 0;
  const account = { id: 'cuenta-1', email: 'persona@example.com' };
  const response = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => body });
  const drive = loadTs('src/services/googleDrive.ts', {
    '@react-native-google-signin/google-signin': { GoogleSignin: {
      configure() {}, signInSilently: async () => ({ type: 'success', data: { user: account, scopes: ['https://www.googleapis.com/auth/drive.appdata'] } }),
      getTokens: async () => ({ accessToken: 'token' }),
    } },
    'expo-secure-store': { getItemAsync: async () => JSON.stringify(account) },
    __fetch: async (url, options) => {
      if (options?.method === 'POST') posts++;
      if (url.includes('alt=media')) return response('cifrado');
      return response({ files: [{ id: 'archivo-1', name: 'mis-finanzas-v1-copia.json', appProperties: { format: '1' }, createdTime: '2026-12-09' }] });
    },
  });
  const uploaded = await drive.uploadDriveBackup('copia', 'cifrado');
  assert.equal(uploaded.id, 'archivo-1');
  assert.equal(posts, 0);
});

test('Drive solicita solo appdata en Android y no configura un cliente web', async () => {
  let configuration;
  let extraScopes;
  let stored;
  const user = { user: { id: 'cuenta-1', email: 'persona@example.com' }, scopes: [] };
  const drive = loadTs('src/services/googleDrive.ts', {
    '@react-native-google-signin/google-signin': { GoogleSignin: {
      configure: (value) => { configuration = value; },
      hasPlayServices: async () => true,
      signIn: async () => ({ type: 'success', data: user }),
      addScopes: async (value) => { extraScopes = value.scopes; return { type: 'success', data: { ...user, scopes: value.scopes } }; },
    } },
    'expo-secure-store': { getItemAsync: async () => null, setItemAsync: async (_key, value) => { stored = value; } },
  });
  const account = await drive.connectDrive();
  assert.equal(account.id, 'cuenta-1');
  assert.equal(JSON.parse(stored).email, 'persona@example.com');
  assert.deepEqual(Array.from(configuration.scopes), ['https://www.googleapis.com/auth/drive.appdata']);
  assert.deepEqual(Array.from(extraScopes), ['https://www.googleapis.com/auth/drive.appdata']);
  assert.equal(configuration.offlineAccess, false);
  assert.equal(Object.hasOwn(configuration, 'webClientId'), false);
});

test('restauración con autenticación fallida deja intacta la base local', async () => {
  let writes = 0;
  const service = loadTs('src/services/backup.ts', {
    'expo-sqlite': {}, 'expo-secure-store': {},
    'expo-file-system': { File: class {}, Paths: { document: 'private' } },
    '../database/connection': { databaseTask: async () => { writes++; } },
    '../database/security': { getLocalDatabaseKey: async () => 'a'.repeat(64) },
    './backupSnapshot': { parseSnapshot: () => ({}) },
    './backupCrypto': { decryptBackup: async () => { throw Error('etiqueta inválida'); } },
    './googleDrive': {},
  });
  await assert.rejects(service.restoreEncryptedBackup('alterado', 'b'.repeat(64)), /etiqueta inválida/);
  assert.equal(writes, 0);
});
