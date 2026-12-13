/** SQLite accepts a native absolute path; expo-file-system File accepts a file:// URI. */
function nativePath(directory: unknown): string {
  if (typeof directory !== 'string' || directory.length === 0) {
    throw new Error('El directorio de SQLite no está disponible.');
  }
  let path = directory;
  if (path.startsWith('file://')) {
    if (path.includes('?') || path.includes('#')) {
      throw new Error('La URI de SQLite no puede incluir parámetros ni fragmentos.');
    }
    path = decodeURIComponent(path.slice('file://'.length));
  }
  if (!path.startsWith('/') || path.includes('\0') ||
      path.split('/').some((part) => part === '.' || part === '..')) {
    throw new Error('El directorio de SQLite debe ser una ruta absoluta válida.');
  }
  return path.replace(/\/+$/, '') || '/';
}

/** Build a File URI without changing the native directory passed to expo-sqlite. */
export function sqliteFileUri(directory: unknown, filename: unknown): string {
  if (typeof filename !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(filename)) {
    throw new Error('Nombre de archivo SQLite inválido.');
  }
  const path = nativePath(directory);
  const segments = path.split('/').map(encodeURIComponent).join('/');
  return `file://${segments === '/' ? '' : segments}/${encodeURIComponent(filename)}`;
}

/** SQLCipher ATTACH needs a native path, not a file:// URI. */
export function sqliteNativePath(fileUri: string): string {
  return nativePath(fileUri);
}
