/** DocumentPicker returns a URI, never a native path or relative filename. */
export function requirePickedFileUri(value: unknown): string {
  if (typeof value !== 'string' ||
      (!/^file:\/\/\/[^?#]+/.test(value) && !/^content:\/\/[^/]+\/.+/.test(value))) {
    throw new Error('El selector no devolvió una URI de archivo válida.');
  }
  return value;
}
