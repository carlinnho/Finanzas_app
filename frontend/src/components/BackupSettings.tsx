import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import { backupNow, getBackupState, restoreEncryptedBackup, restoreFromDrive, setAutomaticBackup, validateDriveBackup } from '../services/backup';
import { createRecoveryKey, decryptBackup, getRecoveryKey, hasRecoveryKey } from '../services/backupCrypto';
import { parseSnapshot } from '../services/backupSnapshot';
import { authenticateDevice } from '../services/deviceAuthentication';
import { connectDrive, disconnectDrive, linkedDriveAccount, listDriveBackups, type DriveBackup } from '../services/googleDrive';
import { syncBackgroundBackupRegistration } from '../services/automaticBackup';
import { colors, fonts, radii } from '../theme';
import { requirePickedFileUri } from '../utils/fileUris';
import { useFinanceData } from '../hooks/useFinanceData';
import { ActionButton } from './ActionButton';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { InfoBanner } from './InfoBanner';
import { SheetModal } from './SheetModal';
import { SurfaceCard } from './SurfaceCard';

type ViewState = { account: { id: string; email: string } | null; keyReady: boolean; automatic: boolean; pending: boolean; lastSuccess: string | null };

export function BackupSettings() {
  const { refreshCurrency } = useFinanceData();
  const [state, setState] = useState<ViewState | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [copies, setCopies] = useState<DriveBackup[] | null>(null);
  const [selected, setSelected] = useState<DriveBackup | null>(null);
  const [enteredKey, setEnteredKey] = useState('');
  const [localRaw, setLocalRaw] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [account, keyReady, status] = await Promise.all([linkedDriveAccount(), hasRecoveryKey(), getBackupState()]);
    setState({ account, keyReady, ...status });
  }, []);

  useEffect(() => { Promise.resolve().then(refresh).catch(() => setError('No se pudo consultar el estado del respaldo.')); }, [refresh]);

  const run = async (label: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setProgress(label); setError(null);
    try { await action(); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'La operación no se pudo completar.'); }
    finally { setBusy(false); setProgress(null); }
  };

  const revealKey = () => void run('Verificando identidad…', async () => {
    const result = await authenticateDevice();
    if (result.kind !== 'success') throw new Error(result.message ?? 'No se pudo verificar tu identidad.');
    const key = await getRecoveryKey();
    if (!key) throw new Error('No existe una clave de recuperación.');
    setShownKey(key);
  });

  const openRestore = () => void run('Consultando respaldos…', async () => {
    const result = await authenticateDevice();
    if (result.kind !== 'success') throw new Error(result.message ?? 'No se pudo verificar tu identidad.');
    setCopies(await listDriveBackups());
  });

  const confirmRestore = () => void run('Verificando respaldo…', async () => {
    if (!selected) return;
    const key = enteredKey.replace(/[\s-]/g, '').toLowerCase();
    await validateDriveBackup(selected.id, key);
    const file = selected;
    Alert.alert('Reemplazar datos locales', 'Se sustituirán todos los datos financieros de este dispositivo. Se creará primero una copia local cifrada. El respaldo automático quedará desactivado.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Restaurar', style: 'destructive', onPress: () => void run('Restaurando información…', async () => {
        await restoreFromDrive(file.id, key);
        await refreshCurrency();
        setSelected(null); setCopies(null); setEnteredKey('');
        Alert.alert('Restauración completada', 'Se recuperaron los datos. Revisa la información antes de crear un nuevo respaldo.');
      }) },
    ]);
  });

  const importLocal = () => void run('Seleccionando archivo cifrado…', async () => {
    const auth = await authenticateDevice();
    if (auth.kind !== 'success') throw new Error(auth.message ?? 'No se pudo verificar tu identidad.');
    const chosen = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
    if (chosen.canceled) return;
    const file = new File(requirePickedFileUri(chosen.assets[0]?.uri));
    if (file.size > 25 * 1024 * 1024) throw new Error('El archivo supera el límite de 25 MB.');
    setLocalRaw(await file.text()); setEnteredKey('');
  });

  const confirmLocal = () => void run('Verificando archivo cifrado…', async () => {
    if (!localRaw) return;
    const key = enteredKey.replace(/[\s-]/g, '').toLowerCase();
    parseSnapshot(await decryptBackup(localRaw, key));
    const raw = localRaw;
    Alert.alert('Reemplazar datos locales', 'Se reemplazarán todos los datos financieros por los del archivo. Se creará una copia local cifrada antes de restaurar.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Restaurar', style: 'destructive', onPress: () => void run('Restaurando información…', async () => {
        await restoreEncryptedBackup(raw, key); await refreshCurrency(); setLocalRaw(null); setEnteredKey('');
        Alert.alert('Restauración completada', 'Revisa tus datos antes de activar el respaldo automático.');
      }) },
    ]);
  });

  const upToDate = Boolean(state?.account && state.keyReady && !state.pending && state.lastSuccess);

  return <>
    <SurfaceCard style={styles.card}>
      <View style={styles.headerRow}>
        <View style={[styles.statusIcon, { backgroundColor: upToDate ? colors.incomeContainer : colors.primaryContainer }]}>
          <AppIcon name={upToDate ? 'cloud-check-outline' : 'cloud-lock-outline'} color={upToDate ? colors.income : colors.primaryText} size={20} />
        </View>
        <View style={styles.headerCopy}>
          <AppText variant="label">{state?.automatic ? 'Respaldo automático activo' : 'Cifrado local SQLCipher activo'}</AppText>
          <AppText variant="small" muted>Último respaldo: {state?.lastSuccess ? new Date(state.lastSuccess).toLocaleString('es-PE') : 'Ninguno confirmado'}</AppText>
        </View>
        <View style={[styles.badge, { backgroundColor: upToDate ? colors.incomeContainer : colors.primaryContainer }]}>
          <AppText variant="labelMd" style={{ color: upToDate ? colors.onIncomeContainer : colors.primaryText }}>{upToDate ? 'Al día' : state?.pending ? 'Pendiente' : 'Local'}</AppText>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.section}>
        <AppText variant="label">Google Drive</AppText>
        <AppText variant="small" muted>{state?.account ? `Vinculado: ${state.account.email}` : 'Sin vincular. El uso local funciona sin conexión.'}</AppText>
        {state?.account ? <ActionButton compact title="Desvincular Drive" variant="outline" disabled={busy} onPress={() => Alert.alert('Desvincular Drive', 'Los datos locales y las copias remotas se conservarán.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Desvincular', onPress: () => void run('Desvinculando…', async () => { await disconnectDrive(); await setAutomaticBackup(false); await syncBackgroundBackupRegistration(false); }) },
        ])} /> : <ActionButton compact title="Vincular Google Drive" icon="google-drive" disabled={busy} onPress={() => void run('Vinculando Drive…', async () => { await connectDrive(); })} />}
      </View>

      <View style={styles.divider} />

      <View style={styles.section}>
        <AppText variant="label">Clave de recuperación</AppText>
        <AppText variant="small" muted>{state?.keyReady ? 'Configurada. Guárdala fuera del dispositivo para poder restaurar en otro Android.' : 'Necesaria para cifrar respaldos y restaurarlos en otro dispositivo.'}</AppText>
        {state?.keyReady ? <ActionButton compact title="Mostrar clave" icon="key-outline" variant="outline" disabled={busy} onPress={revealKey} /> : <ActionButton compact title="Crear clave de recuperación" icon="key-plus" variant="outline" disabled={busy} onPress={() => void run('Creando clave…', async () => setShownKey(await createRecoveryKey()))} />}
      </View>

      <View style={styles.divider} />

      <View style={styles.section}>
        <AppText variant="label">Respaldo automático</AppText>
        <AppText variant="small" muted>{state?.automatic ? 'Activado' : 'Desactivado'} · {state?.pending ? 'Cambios pendientes' : 'Sin cambios pendientes'}</AppText>
        <ActionButton compact title={state?.automatic ? 'Desactivar respaldo automático' : 'Activar respaldo automático'} variant="outline" disabled={busy || !state?.account || !state.keyReady} onPress={() => void run('Actualizando respaldo automático…', async () => {
          const enabled = !state?.automatic;
          await setAutomaticBackup(enabled); await syncBackgroundBackupRegistration(enabled);
        })} />
      </View>

      {progress ? <InfoBanner text={progress} /> : null}
      {error ? <InfoBanner text={error} tone="expense" /> : null}

      <View style={styles.actionRow}>
        <View style={styles.actionCol}>
          <ActionButton compact title="Respaldar ahora" icon="cloud-upload-outline" disabled={busy || !state?.account || !state.keyReady} onPress={() => void run('Cifrando y verificando en Drive…', async () => { await backupNow(); Alert.alert('Respaldo confirmado', 'La copia cifrada se verificó en Google Drive.'); })} />
        </View>
        <View style={styles.actionCol}>
          <ActionButton compact title="Restaurar datos" icon="restore" variant="outline" disabled={busy || !state?.account} onPress={openRestore} />
        </View>
      </View>
      <ActionButton compact title="Importar archivo cifrado" icon="file-import-outline" variant="outline" disabled={busy} onPress={importLocal} />
    </SurfaceCard>
    <SheetModal title="Clave de recuperación" visible={shownKey !== null} onClose={() => setShownKey(null)}>
      <InfoBanner text="Guarda esta clave en un lugar seguro fuera del teléfono. Si la pierdes, podrías no poder recuperar tus respaldos." />
      <View style={styles.secretBox}>
        <AppText selectable style={styles.secret}>{shownKey}</AppText>
      </View>
      <ActionButton title="Ya la guardé" onPress={() => setShownKey(null)} />
    </SheetModal>
    <SheetModal title="Importar respaldo cifrado" visible={localRaw !== null} onClose={() => { setLocalRaw(null); setEnteredKey(''); }}>
      <AppText muted>Introduce la clave que guardaste al exportar. El archivo se verificará antes de reemplazar los datos.</AppText>
      <TextInput accessibilityLabel="Clave de recuperación del archivo" autoCapitalize="none" autoCorrect={false} secureTextEntry value={enteredKey} onChangeText={setEnteredKey} placeholder="64 caracteres" placeholderTextColor={colors.subtle} selectionColor={colors.primary} style={styles.input} />
      <ActionButton title="Verificar y restaurar" disabled={busy || !enteredKey} onPress={confirmLocal} />
    </SheetModal>
    <SheetModal title="Respaldos disponibles" visible={copies !== null} onClose={() => { setCopies(null); setSelected(null); }}>
      {copies?.length ? copies.map((file) => <Pressable key={file.id} style={[styles.copy, selected?.id === file.id && styles.copySelected]} onPress={() => { setSelected(file); setEnteredKey(''); }}>
        <AppText variant="label">{file.createdTime ? new Date(file.createdTime).toLocaleString('es-PE') : 'Fecha no disponible'}</AppText>
        <AppText variant="small" muted>Esquema {file.appProperties?.schema ?? 'desconocido'} · {file.size ? `${Math.round(Number(file.size) / 1024)} KB` : 'Tamaño no disponible'} · Disponible</AppText>
      </Pressable>) : <AppText muted>No hay copias disponibles en esta cuenta.</AppText>}
      {selected ? <View style={styles.restore}>
        <AppText variant="label">Clave de recuperación de esta copia</AppText>
        <TextInput accessibilityLabel="Clave de recuperación" autoCapitalize="none" autoCorrect={false} secureTextEntry value={enteredKey} onChangeText={setEnteredKey} placeholder="64 caracteres" placeholderTextColor={colors.subtle} selectionColor={colors.primary} style={styles.input} />
        <ActionButton title="Verificar y restaurar" disabled={busy || !enteredKey} onPress={confirmRestore} />
      </View> : null}
    </SheetModal>
  </>;
}

const styles = StyleSheet.create({
  card: { gap: 14, marginBottom: 16 },
  headerRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  statusIcon: { alignItems: 'center', borderRadius: 99, height: 40, justifyContent: 'center', width: 40 },
  headerCopy: { flex: 1, gap: 2 },
  badge: { borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 4 },
  divider: { backgroundColor: colors.outlineVariant, height: 1 },
  section: { gap: 8 },
  actionRow: { flexDirection: 'row', gap: 8, paddingTop: 4 },
  actionCol: { flex: 1 },
  secretBox: { backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: radii.md, borderWidth: 1, padding: 14 },
  secret: { color: colors.text, fontFamily: fonts.medium, fontSize: 14, lineHeight: 22 },
  copy: { backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: radii.md, borderWidth: 1, gap: 2, padding: 12 },
  copySelected: { borderColor: colors.primary },
  restore: { gap: 12 },
  input: { backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: radii.input, borderWidth: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 14, minHeight: 48, paddingHorizontal: 14 },
});
