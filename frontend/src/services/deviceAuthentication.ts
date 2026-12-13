import * as LocalAuthentication from 'expo-local-authentication';

import type { AuthenticationOutcome } from '../types/authentication';

const NO_DEVICE_SECURITY_MESSAGE =
  'Configura una huella, un rostro compatible o un bloqueo de pantalla (PIN, patrón o contraseña) en Android para usar la aplicación.';

/** The Android system owns the prompt and credential verification. */
export async function authenticateDevice(): Promise<AuthenticationOutcome> {
  try {
    const enrolledLevel = await LocalAuthentication.getEnrolledLevelAsync();

    if (enrolledLevel === LocalAuthentication.SecurityLevel.NONE) {
      return { kind: 'unavailable', message: NO_DEVICE_SECURITY_MESSAGE };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Desbloquear Mis finanzas',
      promptSubtitle: 'Confirma tu identidad con la seguridad de Android',
      biometricsSecurityLevel: 'strong',
      disableDeviceFallback: false,
    });

    if (result.success) {
      return { kind: 'success' };
    }

    if (result.error === 'not_enrolled' || result.error === 'passcode_not_set') {
      return { kind: 'unavailable', message: NO_DEVICE_SECURITY_MESSAGE };
    }

    if (
      result.error === 'user_cancel' ||
      result.error === 'app_cancel' ||
      result.error === 'system_cancel'
    ) {
      return {
        kind: 'denied',
        message: 'Autenticación cancelada. Vuelve a intentarlo para acceder.',
      };
    }

    return {
      kind: 'denied',
      message: 'No se pudo verificar tu identidad. Vuelve a intentarlo.',
    };
  } catch {
    return {
      kind: 'denied',
      message: 'No se pudo abrir la autenticación de Android. Vuelve a intentarlo.',
    };
  }
}
