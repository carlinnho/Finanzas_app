import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';

import { backupNow, getBackupState, uploadPreparedInBackground } from './backup';
import { linkedDriveAccount } from './googleDrive';
import { hasRecoveryKey } from './backupCrypto';

const TASK = 'finance-upload-encrypted-backup';
let timer: ReturnType<typeof setInterval> | null = null;
let nextAttempt = 0;
let failures = 0;

TaskManager.defineTask(TASK, async () => {
  const successful = await uploadPreparedInBackground();
  return successful ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
});

export async function syncBackgroundBackupRegistration(enabled: boolean): Promise<void> {
  const registered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (enabled && !registered) {
    if (await BackgroundTask.getStatusAsync() === BackgroundTask.BackgroundTaskStatus.Available) {
      await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
    }
  } else if (!enabled && registered) {
    await BackgroundTask.unregisterTaskAsync(TASK);
  }
}

async function attemptAutomaticBackup(): Promise<void> {
  if (AppState.currentState !== 'active' || Date.now() < nextAttempt) return;
  const state = await getBackupState();
  await syncBackgroundBackupRegistration(state.automatic);
  if (!state.automatic || !state.pending || !await linkedDriveAccount() || !await hasRecoveryKey()) return;
  try {
    await backupNow(false);
    failures = 0;
    nextAttempt = Date.now() + 60_000;
  } catch {
    failures += 1;
    nextAttempt = Date.now() + Math.min(30 * 60_000, 60_000 * 2 ** Math.min(failures, 5));
  }
}

export function startAutomaticBackup(): () => void {
  if (timer) clearInterval(timer);
  void attemptAutomaticBackup();
  timer = setInterval(() => void attemptAutomaticBackup(), 45_000);
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') void attemptAutomaticBackup();
  });
  return () => {
    subscription.remove();
    if (timer) clearInterval(timer);
    timer = null;
  };
}
