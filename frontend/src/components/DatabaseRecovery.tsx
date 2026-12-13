import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import { recoverInaccessibleDatabase } from '../database/security';
import { decryptBackup } from '../services/backupCrypto';
import { parseSnapshot } from '../services/backupSnapshot';
import { connectDrive, downloadDriveBackup, listDriveBackups, type DriveBackup } from '../services/googleDrive';
import { colors, fonts, radii } from '../theme';
import { requirePickedFileUri } from '../utils/fileUris';
import { ActionButton } from './ActionButton';
import { AppText } from './AppText';
import { InfoBanner } from './InfoBanner';

export function DatabaseRecovery({ onRecovered }: { onRecovered: () => void }) {
  const [copies, setCopies] = useState<DriveBackup[]>([]);
  const [raw, setRaw] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'La recuperación falló.'); }
    finally { setBusy(false); }
  };

  const verify = () => void run(async () => {
    if (!raw) throw new Error('Selecciona un respaldo.');
    const normalized = key.replace(/[\s-]/g, '').toLowerCase();
    parseSnapshot(await decryptBackup(raw, normalized));
    Alert.alert('Recuperar base local', 'La base antigua no se puede abrir porque falta su clave de Android. El respaldo ya fue verificado. ¿Crear una nueva base cifrada con sus datos?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Recuperar', onPress: () => void run(async () => {
        await recoverInaccessibleDatabase(raw, normalized);
        onRecovered();
      }) },
    ]);
  });

  return <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
    <AppText variant="headline">Recuperar datos</AppText>
    <InfoBanner text="Falta la clave local de la base cifrada. La app permanecerá bloqueada hasta recuperar un respaldo válido. La base anterior no se sobrescribirá sin tu confirmación." tone="expense" />
    <ActionButton title="Vincular Google Drive" disabled={busy} onPress={() => void run(async () => { await connectDrive(); setCopies(await listDriveBackups()); })} />
    <ActionButton title="Consultar copias de Drive" variant="outline" disabled={busy} onPress={() => void run(async () => setCopies(await listDriveBackups()))} />
    {copies.map((copy) => <ActionButton key={copy.id} title={copy.createdTime ? new Date(copy.createdTime).toLocaleString('es-PE') : 'Copia disponible'} variant="outline" disabled={busy} onPress={() => void run(async () => setRaw(await downloadDriveBackup(copy.id)))} />)}
    <ActionButton title="Elegir archivo cifrado" variant="outline" disabled={busy} onPress={() => void run(async () => {
      const chosen = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (!chosen.canceled) {
        const file = new File(requirePickedFileUri(chosen.assets[0]?.uri));
        if (file.size > 25 * 1024 * 1024) throw new Error('El archivo supera 25 MB.');
        setRaw(await file.text());
      }
    })} />
    {raw ? <><AppText variant="label">Clave de recuperación</AppText><TextInput accessibilityLabel="Clave de recuperación" autoCapitalize="none" autoCorrect={false} secureTextEntry value={key} onChangeText={setKey} placeholder="64 caracteres" placeholderTextColor={colors.subtle} selectionColor={colors.primary} style={styles.input} /><ActionButton title="Verificar y recuperar" disabled={busy || !key} onPress={verify} /></> : null}
    {error ? <InfoBanner text={error} tone="expense" /> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.background, flexGrow: 1, gap: 14, padding: 24 },
  input: { backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: radii.input, borderWidth: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 14, minHeight: 48, paddingHorizontal: 14 },
});
