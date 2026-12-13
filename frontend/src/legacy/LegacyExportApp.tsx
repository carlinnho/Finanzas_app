import { useEffect, useState } from 'react';
import { Alert, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as ScreenCapture from 'expo-screen-capture';

import { DOMAIN_TABLES } from '../database/backupSchema';
import { createRecoveryKey, encryptBackup, getRecoveryKey } from '../services/backupCrypto';
import { authenticateDevice } from '../services/deviceAuthentication';

export default function LegacyExportApp() {
  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync('finance-legacy-export');
    return () => { void ScreenCapture.allowScreenCaptureAsync('finance-legacy-export'); };
  }, []);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const exportData = async () => {
    if (busy) return;
    setBusy(true); setMessage(null);
    let db: SQLite.SQLiteDatabase | null = null;
    try {
      const auth = await authenticateDevice();
      if (auth.kind !== 'success') throw new Error(auth.message ?? 'Autenticación cancelada.');
      db = await SQLite.openDatabaseAsync('mis-finanzas.db');
      const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      if (version?.user_version !== 1) throw new Error('La base de Expo Go no tiene la versión esperada.');
      const tables: Record<string, Record<string, string | number | null>[]> = {};
      await db.withTransactionAsync(async () => {
        for (const table of DOMAIN_TABLES) {
          tables[table] = await db!.getAllAsync<Record<string, string | number | null>>(`SELECT * FROM ${table}`);
        }
      });
      tables.configuracion = tables.configuracion.map((row) => ({ id: row.id, moneda_codigo: row.moneda_codigo, respaldo_automatico: 0, ultimo_respaldo: null }));
      const recovery = await getRecoveryKey() ?? await createRecoveryKey();
      const encrypted = await encryptBackup(JSON.stringify({ schemaVersion: 2, tables }), recovery);
      const file = new File(Paths.cache, `mis-finanzas-v1-${encrypted.id}.json`);
      await file.write(JSON.stringify(encrypted));
      if (!await Sharing.isAvailableAsync()) throw new Error('Este dispositivo no permite compartir el archivo cifrado.');
      setKey(recovery);
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Guardar respaldo cifrado' });
      file.delete();
      setMessage('Comprueba que guardaste el archivo cifrado y la clave fuera de Expo Go antes de cambiar de instalación.');
    } catch (cause) {
      Alert.alert('No se pudo exportar', cause instanceof Error ? cause.message : 'Inténtalo de nuevo.');
    } finally {
      await db?.closeAsync();
      setBusy(false);
    }
  };

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.body}>
    <Text style={styles.title}>Exportar desde Expo Go</Text>
    <Text style={styles.note}>Esta herramienta crea una copia cifrada de la base anterior. Los datos originales permanecen en Expo Go.</Text>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void exportData()} style={styles.button}><Text style={styles.buttonText}>{busy ? 'Preparando…' : 'Autenticar y exportar'}</Text></Pressable>
    {key ? <View style={styles.card}><Text style={styles.note}>Clave de recuperación. Guárdala fuera del teléfono; se necesita para importar.</Text><Text selectable style={styles.key}>{key}</Text></View> : null}
    {message ? <Text style={styles.note}>{message}</Text> : null}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { backgroundColor: '#F6FAFA', flex: 1 }, body: { gap: 20, padding: 24 },
  title: { color: '#14242A', fontSize: 26, fontWeight: '700' }, note: { color: '#425760', fontSize: 16, lineHeight: 24 },
  button: { backgroundColor: '#0F766E', borderRadius: 12, padding: 16 }, buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, gap: 12, padding: 16 }, key: { color: '#14242A', fontSize: 16, lineHeight: 24 },
});
