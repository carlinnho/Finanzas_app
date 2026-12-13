# Fase 8: respaldo y seguridad

**Estado:** implementada en código, pendiente de validación en Android físico y de restauración real desde Google Drive en una instalación independiente. No marcar la fase como completada antes de esa prueba.

## Arquitectura

- `frontend/src/database/security.ts` abre solo `mis-finanzas-secure.db` con SQLCipher, comprueba `cipher_version` e integridad y administra la migración desde `mis-finanzas.db`.
- La clave local de 256 bits proviene de `expo-crypto` y se guarda en `expo-secure-store`. Nunca se incluye en respaldos. Si existe una base cifrada sin clave, se bloquea la apertura y aparece el flujo de recuperación.
- `backupSchema.ts` añade una tabla técnica `backup_state` y triggers a las 14 tablas de dominio. La revisión se incrementa en la misma transacción que cada escritura. Las 14 tablas financieras no se modifican. La migración de `user_version` 1 a 2 es atómica y no destructiva.
- `backupSnapshot.ts` captura las 14 tablas en una transacción serializada. La configuración de Drive, la fecha de respaldo y la preferencia de respaldo automático quedan fuera de la instantánea restaurable.
- `backupCrypto.ts` cifra la instantánea con AES-256-GCM de `expo-crypto`, nonce aleatorio de 12 bytes y etiqueta de 16 bytes. La clave de recuperación independiente tiene 256 bits aleatorios y se muestra al propietario para guardarla fuera del teléfono. Los metadatos públicos se autentican como AAD. El archivo no contiene claves ni tokens.
- `googleDrive.ts` usa el scope `https://www.googleapis.com/auth/drive.appdata`, Google Sign-In nativo y Drive REST v3. Solo escribe en `appDataFolder`. Tras subir, vuelve a descargar y compara el archivo cifrado; conserva las cinco copias más recientes y poda las anteriores solo después de verificar una nueva.
- `automaticBackup.ts` intenta respaldar cambios cada 45 segundos con agrupación y espera progresiva tras fallos, al volver al primer plano y mediante Expo Background Task cuando Android lo permita. El trabajo en segundo plano solo sube un archivo **ya cifrado**; no abre la base financiera ni solicita biometría.
- `backup.ts` serializa respaldo y restauración. Antes de reemplazar datos crea una copia local cifrada; valida esquema, UUID, relaciones, sumas y `PRAGMA integrity_check`. Al restaurar una copia antigua desactiva el respaldo automático hasta revisión explícita.
- `expo-screen-capture` protege la interfaz y la vista de aplicaciones recientes. `android.allowBackup=false` excluye la base, Secure Store, tokens y archivos temporales del Auto Backup de Android. El mecanismo principal es Drive API.

## Formato del archivo

JSON UTF-8 con `format`, `version`, `id`, `createdAt`, `schemaVersion`, `appVersion`, `algorithm` y `combined`. `combined` contiene nonce, texto cifrado y etiqueta GCM en Base64. La instantánea de las 14 tablas solo existe dentro del texto cifrado. Versión actual del formato: 1; esquema: 2. El nombre remoto solo contiene un UUID, sin importes ni descripciones.

## Migración desde SQLite sin cifrar

En Android, `SQLite.defaultDatabaseDirectory` es una ruta nativa absoluta (`/data/.../SQLite`), mientras que `expo-file-system` necesita una URI absoluta (`file:///data/.../SQLite`). `frontend/src/database/databasePaths.ts` convierte únicamente las referencias usadas por `new File()`; `expo-sqlite` sigue recibiendo nombres de base y SQLCipher `ATTACH` recibe una ruta nativa. Los mensajes de desarrollo `[database]` indican la etapa de inicialización sin imprimir claves ni datos financieros. Si Metro muestra una versión anterior del error, recargar la development build conectada al bundle nuevo; no hay cambios nativos en esta corrección.

En una **misma instalación nativa** que ya tenga `mis-finanzas.db`, al desbloquear se crea una copia temporal consistente con la API de backup de SQLite. SQLCipher abre la copia como `KEY ''` y la convierte con `sqlcipher_export('main','plaintext')`. Se fija `user_version=1`, se comparan cantidades, sumas y moneda y se comprueban integridad y claves foráneas. Solo entonces se borra la base anterior y la copia temporal. Si falla, la base original permanece y la app no continúa con una base sin cifrar. La API de backup de SQLCipher por sí sola **no** puede copiar directamente de texto plano a cifrado; por eso se usa `sqlcipher_export`.

Eliminación de archivos en memoria flash no garantiza borrado forense de bloques antiguos; el cifrado del almacenamiento Android y la exclusión de Auto Backup reducen esa exposición. No desinstalar una app con datos importantes antes de verificar un respaldo externo.

## Datos de Expo Go

Expo Go y la development build tienen almacenamiento distinto. Para exportar datos anteriores **sin desinstalar Expo Go**:

1. Desde PowerShell, en `frontend`, ejecutar `$env:EXPO_PUBLIC_LEGACY_EXPORT='1'; npx expo start --go --clear`.
2. Abrir en el mismo dispositivo y proyecto de Expo Go donde están los datos. Si indica que no encuentra la base versión 1, detenerse: puede ser otra URL/identidad de proyecto; no borrar Expo Go.
3. Pulsar **Autenticar y exportar**. Guardar el archivo cifrado mediante la hoja de compartir en un lugar externo y anotar la clave de recuperación de 64 caracteres fuera del teléfono. Comprobar que ambos se conservaron.
4. Detener Metro y ejecutar `Remove-Item Env:EXPO_PUBLIC_LEGACY_EXPORT`. Instalar la development build, abrir Configuración y usar **Importar archivo cifrado**. Introducir la clave y confirmar el reemplazo.

Esta herramienta solo lee la base de Expo Go y no la elimina. No compartir una copia sin cifrar.

## Google Cloud y development build

El paquete Android confirmado es `com.misfinanzas.personal`. El cliente OAuth Android creado en Google Cloud es `672686870499-f1t05kj4919m4aktd8dkn309hcafiv6u.apps.googleusercontent.com`, asociado a SHA-1 `9A:F5:2B:BC:48:FA:3B:CD:01:7F:53:B7:73:52:F4:B8:E7:5D:AF:FF`. Son identificadores públicos de configuración, no secretos; no se incorporan al código del frontend. Cambiar el paquete crea otra instalación con almacenamiento diferente.

1. El proyecto de Google Cloud ya tiene Drive API y el scope `drive.appdata` habilitados. Si la pantalla de consentimiento OAuth está en modo de prueba, añadir la cuenta como usuario de prueba.
2. Comprobar que la development build de EAS se firma **exactamente** con SHA-1 `9A:F5:2B:BC:48:FA:3B:CD:01:7F:53:B7:73:52:F4:B8:E7:5D:AF:FF`. Consultar `npx eas-cli@latest credentials --platform android` o descargar el keystore y ejecutar `keytool -list -v -keystore <ruta> -alias <alias>`. Si la huella difiere, crear otro cliente OAuth Android para esa huella dentro del mismo proyecto de Google Cloud. Si se compila localmente con el certificado de depuración, registrar también su SHA-1.
4. En `frontend`, ejecutar `npx eas-cli@latest login`, luego `npx eas-cli@latest build --platform android --profile development`. Instalar el APK interno en Android, iniciar Metro con `npx expo start --dev-client` y abrir el proyecto desde la development build.
5. En Configuración, vincular Drive. La app solicita solo `drive.appdata`. Crear y guardar la clave de recuperación, realizar un respaldo manual y verificar el mensaje de confirmación.

La integración actual usa el módulo Android nativo `GoogleSignin` de `@react-native-google-signin/google-signin`, con `offlineAccess: false`. Google Cloud reconoce el cliente Android por paquete y SHA-1; **el ID de cliente Android no debe pasarse como `webClientId`**. La app obtiene un token de acceso para llamar a Drive directamente, sin servidor, ID token ni código de autorización de servidor. El permiso `drive.appdata` se verifica tras vincular y se solicita de nuevo si faltó en el consentimiento inicial. La autorización de Drive es opcional y no sustituye la autenticación biométrica que protege la app. [Configuración Android del módulo](https://react-native-google-signin.github.io/docs/setting-up/get-config-file), [API Original](https://react-native-google-signin.github.io/docs/original).

El módulo Original utiliza el SDK nativo heredado de Google, que el proveedor mantiene funcional pero considera obsoleto. La alternativa Universal de esa biblioteca usa Google Identity Services/Credential Manager, requiere licencia comercial y un **cliente OAuth adicional de tipo Web**. Otra implementación abierta basada en Nitro también solicita un cliente Web y aún no declara compatibilidad con React Native 0.88, versión de este proyecto. Por eso se conserva la integración nativa Android existente hasta poder validar una alternativa moderna sin arriesgar el respaldo. Si se migra a una biblioteca que necesita `webClientId`, crear en el **mismo proyecto** un cliente OAuth de tipo **Aplicación web**, usar únicamente su ID público en la configuración nativa, conservar el cliente Android de paquete/SHA-1 y no habilitar `offlineAccess` ni incorporar secreto web o backend. [Universal Sign-In](https://react-native-google-signin.github.io/docs/one-tap), [compatibilidad Nitro](https://react-native-nitro-google-sign-in.github.io/docs/getting-started/compatibility/).

SQLCipher y Google Sign-In nativo requieren la development build; no funcionan como flujo completo en Expo Go. No se ha creado APK de producción. [Expo SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/), [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/), [Drive appDataFolder](https://developers.google.com/workspace/drive/api/guides/appdata).

## Restauración y recuperación

Desde Configuración, **Restaurar información** solicita otra verificación nativa, muestra copias de Drive, recibe la clave de recuperación, valida el archivo y pide confirmación antes de reemplazar datos. **Importar archivo cifrado** permite recuperar una exportación de Expo Go sin Drive. Si falta la clave local de SQLCipher, se muestra una pantalla separada para obtener un respaldo verificado antes de crear otra base local.

Perder la clave de recuperación puede volver irrecuperables los respaldos. Perder la clave local de SQLCipher impide abrir esa base; un respaldo externo válido y la clave de recuperación permiten crear una nueva. Al desvincular Drive no se eliminan ni datos locales ni copias remotas.

## Validación realizada y pendiente

- Ejecutados: `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor` (20/20), `npm run test:finance` y `npm run test:backup`.
- Los tests locales cubren migración técnica v1→v2, cambios pendientes, reglas financieras previas, el envoltorio AES-GCM con un adaptador criptográfico de Node (clave equivocada y metadatos alterados), formato/UUID inválidos, deduplicación y reintento tras una subida fallida sin generar otro ID. La implementación nativa de `expo-crypto` requiere Android para su validación final.
- **Pendiente en Android físico:** comprobar SQLCipher real y migración de una base con datos, exportación desde Expo Go, OAuth con certificado SHA-1, subida/verificación Drive, tareas en segundo plano y bloqueo de capturas.
- **Pendiente obligatorio para cerrar fase 8:** instalar la app en otro Android o instalación independiente, vincular la misma cuenta, introducir la clave guardada, restaurar desde Drive y comparar UUID, relaciones, moneda y resultados financieros. Verificar también rechazo con clave equivocada, red desconectada, revocación OAuth y fallo de restauración sin pérdida del estado anterior.

El respaldo es recuperación, no sincronización simultánea entre dispositivos. Android controla el momento de las tareas en segundo plano; el intervalo de 15 minutos es mínimo aproximado, no una garantía.

El formato JSON actual se procesa en memoria y limita cada archivo a 25 MB. Si la base crece por encima de ese tamaño, habrá que implementar una exportación cifrada en streaming antes de respaldarla.
