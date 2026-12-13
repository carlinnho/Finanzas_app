# Mis Finanzas

![Plataforma](https://img.shields.io/badge/Plataforma-Android-3DDC84?logo=android&logoColor=white)
![Arquitectura](https://img.shields.io/badge/Arquitectura-Offline--First-5C7CFF)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)
![SQLCipher](https://img.shields.io/badge/Base%20de%20datos-SQLite%20%2B%20SQLCipher-003B57?logo=sqlite&logoColor=white)
![Cifrado](https://img.shields.io/badge/Respaldo-AES--256--GCM-16A34A)

Aplicación móvil Android de finanzas personales **offline-first**, sin registro ni cuentas de servidor, diseñada para controlar ingresos, gastos, sueldo con descuentos AFP/ONP, presupuestos mensuales y ahorros/metas con privacidad local total (base cifrada con **SQLCipher** + bloqueo biométrico nativo) y respaldo cifrado opcional de extremo a extremo en **Google Drive**.

---

## Stack tecnológico

| Capa | Tecnología | Uso principal |
| :--- | :--- | :--- |
| **Aplicación móvil** | React Native `0.88` + Expo `~58` + TypeScript `~6.0` | Interfaz nativa Android en tema oscuro con cifras tabulares (`Inter`) y navegación stack (`@react-navigation`) |
| **Persistencia local** | `expo-sqlite` + **SQLCipher** (`user_version = 2`) | 14 tablas de dominio financiero + tabla técnica `backup_state` con triggers y claves foráneas estrictas |
| **Seguridad en dispositivo** | `expo-local-authentication` + `expo-secure-store` + `expo-screen-capture` | Desbloqueo con huella/rostro/PIN de Android, clave SQLCipher de 256 bits en Secure Store y bloqueo de capturas |
| **Respaldo en la nube** | `expo-crypto` (**AES-256-GCM**) + Google Drive REST v3 (`appDataFolder`) | Cifrado local autenticado con clave de recuperación de 64 caracteres, respaldo manual y automático en segundo plano |
| **Gráficos y UI** | `react-native-svg` + `@expo/vector-icons` | Dona de gastos por categoría, halos radiales y selectores de calendario nativos sin dependencias externas |
| **Backend base (opcional)** | Python `3.11+` + FastAPI `0.166` + Uvicorn | Servicio base en `backend/` listo para futuras extensiones (la app **no depende** de él para funcionar) |

---

## Descargar la aplicación (Android)

<!-- Reemplaza <TU_USUARIO>/<TU_REPO> (o el enlace directo al archivo .apk) cuando publiques el Release en GitHub -->
[![Descargar APK para Android](https://img.shields.io/badge/Descargar%20APK-GitHub%20Releases%20(Latest)-5C7CFF?style=for-the-badge&logo=github)](https://github.com/<TU_USUARIO>/<TU_REPO>/releases/latest)

> **Nota para mantenimiento:** actualiza la URL anterior apuntando a `https://github.com/<TU_USUARIO>/<TU_REPO>/releases/latest` (o al enlace directo del `.apk`) al publicar tu release en GitHub.

### Requisitos mínimos en Android
- Dispositivo Android con **seguridad de pantalla configurada** (huella digital, reconocimiento facial seguro, PIN o patrón).
- No requiere conexión a internet para el uso diario; solo se necesita conexión si decides vincular Google Drive para respaldos cifrados.

### Cómo instalar el APK en tu celular
1. Descarga el archivo `.apk` desde el enlace de **GitHub Releases** de arriba.
2. Abre el archivo descargado desde tu navegador o gestor de archivos.
3. Si Android lo solicita, habilita temporalmente **"Instalar apps desconocidas"** para tu navegador o explorador de archivos y confirma la instalación.
4. Abre **Mis Finanzas** y desbloquéala con la biometría o el PIN/patrón de tu dispositivo.

---

## Funciones principales

- **Acceso seguro y privacidad local:** desbloqueo obligatorio mediante la seguridad nativa de Android (sin contraseñas propias), bloqueo de capturas de pantalla y ocultamiento en vista de apps recientes (`expo-screen-capture`), más exclusión del Auto Backup de Android (`allowBackup: false`).
- **Dashboard financiero mensual:** saldo disponible real con arrastre del saldo del mes anterior (sin duplicarlo como ingreso nuevo), sobrante mensual, totales de ingresos y gastos, gráfico de dona por categoría, resumen de presupuesto, avance de metas y movimientos recientes.
- **Ingresos y gastos con exactitud en centavos:** registro, edición y eliminación con aritmética entera exacta (`INTEGER` / `BigInt`, sin errores de punto flotante) y selector interactivo de calendario.
- **Calculadora y registro de sueldo (AFP / ONP):** ingreso de sueldo bruto, régimen de pensión editable (`AFP Integra`, `Prima AFP`, `Profuturo AFP`, `AFP Habitat`, `ONP`) y descuentos dinámicos por importe fijo o porcentaje sobre el bruto, registrando automáticamente el sueldo neto.
- **Presupuestos mensuales inteligentes:** asignaciones por monto fijo o porcentaje sobre ingresos netos reales del mes, copia rápida de reglas del mes anterior y **asignación automática de cuotas para metas activas con fecha objetivo**, con distribución entera exacta y proyección estable en meses futuros (personalizable mes a mes sin duplicar reglas).
- **Ahorros generales y metas de ahorro:** separados del gasto de consumo (los aportes reservan saldo disponible y los retiros lo devuelven), con validación cronológica de saldos, pestañas de **En curso / Completadas / Archivados** para metas y **Activos / Archivados** para ahorros generales.
- **Historial y categorías personalizables:** búsqueda por texto, filtros combinables por tipo, periodo mensual (selector visual de mes/año) y categoría, además de creación, edición y archivado/reactivación de categorías sin alterar el historial.
- **Moneda única con integridad:** soporte para **PEN (`S/`)**, **USD (`$`)** y **EUR (`€`)** con bloqueo automático del cambio de moneda una vez que existen importes registrados, evitando mezclar monedas o reinterpretar históricos.
- **Respaldo cifrado de extremo a extremo:** instantánea atómica de las 14 tablas financieras cifrada con **AES-256-GCM** y clave de recuperación independiente de 64 caracteres hexadecimales, subida a la carpeta privada `appDataFolder` de Google Drive, respaldo automático en segundo plano y restauración desde Drive o desde archivo local cifrado.

---

## Guía de uso paso a paso

### 1. Primer acceso y desbloqueo
Al abrir la app verás la pantalla de bloqueo. Toca el medallón de huella o el botón **Desbloquear aplicación** para validar tu identidad con la seguridad de Android. Si quieres bloquear la app manualmente en cualquier momento, ve a **Configuración → Seguridad → Bloquear aplicación ahora**.

### 2. Elegir moneda principal
Antes de registrar tu primer movimiento, entra al ícono de engranaje (**Configuración**, esquina superior derecha del Dashboard) y elige tu moneda: **PEN (`S/`)**, **USD (`$`)** o **EUR (`€`)**.

> **Importante:** una vez que registres el primer movimiento, ahorro o meta, el cambio de moneda se bloquea automáticamente para proteger la consistencia de tus saldos (la app no realiza conversiones automáticas de tipo de cambio).

### 3. Registrar gastos, ingresos y sueldo con AFP
- Toca el botón azul **`+`** en el centro de la barra inferior (o los accesos rápidos **Ingreso** / **Gasto** del Dashboard) y elige:
  - **Registrar gasto** o **Registrar ingreso:** escribe el monto, elige la categoría en la grilla, selecciona la fecha en el calendario y agrega una descripción opcional.
  - **Registrar sueldo con AFP:** ingresa tu sueldo bruto, fecha de recepción, régimen AFP/ONP y añade cada descuento de tu boleta (fijo o porcentaje). La app calcula en vivo el sueldo neto y lo guarda como ingreso bajo la categoría **Sueldo**.
- Para **editar o eliminar** cualquier registro, ve a la pestaña **Historial**, toca el movimiento y elige **Editar** o **Eliminar** (previa confirmación).

### 4. Gestionar categorías personalizadas
Desde **Registrar gasto / ingreso → + Personalizar** (o **Crear nueva**) accedes a **Categorías**:
- Selecciona **Gasto** o **Ingreso**, escribe el nombre, elige ícono y color, y guarda.
- Puedes renombrar categorías existentes o **archivarlas / reactivarlas** cuando ya no las uses: una categoría archivada deja de aparecer para nuevos movimientos, pero conserva intacto todo su historial pasado.

### 5. Usar Ahorros generales y Metas de ahorro
En la pestaña **Ahorros** puedes alternar entre **Metas de ahorro** y **Ahorros generales**:
- **Regla contable:** aportar a un ahorro reserva dinero de tu saldo disponible y retirarlo lo devuelve a tu disponible. Ninguna operación de ahorro se contabiliza como gasto de consumo ni como ingreso nuevo.
- **Meta con fecha objetivo:** al definir un monto objetivo y seleccionar una **Fecha objetivo** en el calendario, la app muestra en vista previa cuántos presupuestos mensuales calendario abarca (por ejemplo, `11 presupuestos mensuales (dic 2026 – oct 2027) · S/ 181.82/mes`) y genera su cuota mensual automáticamente en **Presupuesto**.
- **Meta sin fecha objetivo:** si dejas la fecha vacía, la meta funciona con seguimiento de progreso y aportes manuales, pero **no** se asigna automáticamente al presupuesto mensual.
- **Archivados:** al archivar una meta (o un ahorro general con saldo cero), se mueve a la pestaña **Archivados**, donde puedes revisar su historial o reactivarlo cuando quieras.

### 6. Planificar el Presupuesto mensual
En la pestaña **Presupuesto**:
- Usa las flechas `<` y `>` para moverte entre meses, **Crear** para agregar una asignación nueva (a una categoría de gasto, ahorro general o meta) y **Copiar mes anterior** para replicar tus reglas manuales del mes previo.
- Cada regla puede ser por **Monto fijo** o **Porcentaje (%)** sobre los ingresos netos del mes (ambas modalidades conviven en el mismo presupuesto).
- Las metas activas con fecha objetivo aparecen automáticamente en **Destinado al ahorro** con la etiqueta **`Auto`**, proyectando cuotas estables en meses futuros y reajustándose según tus aportes reales. Si deseas cambiar la cuota solo para un mes puntual, toca **Personalizar** para crear una regla manual ese mes (si luego la eliminas, vuelve la cuota automática).

### 7. Configurar respaldo cifrado y restaurar en otro celular
Ve a **Configuración → Respaldo en la nube**:
1. Toca **Vincular Google Drive** y autoriza el permiso privado de aplicación (`drive.appdata`).
2. Toca **Crear clave de recuperación** y **guarda la clave de 64 caracteres fuera del teléfono** (en un gestor de contraseñas o respaldo físico seguro). Sin esa clave no es posible descifrar tus copias.
3. Toca **Respaldar ahora** para subir y verificar tu primera copia cifrada, y opcionalmente activa **Respaldo automático**.
4. **Para restaurar en otro Android:** instala la app, entra a **Configuración → Respaldo en la nube**, vincula la misma cuenta de Google Drive, toca **Restaurar datos** (o **Importar archivo cifrado** si tienes un archivo local), selecciona la copia, ingresa tu clave de recuperación de 64 caracteres y confirma el reemplazo.

---

## Instalación para desarrolladores (Clonar en otro equipo)

### Requisitos previos
- **Git**
- **Node.js `>= 22`** (requerido para `node:sqlite` en las pruebas automatizadas) y **npm**
- **Python `3.11+`** (para las pruebas de esquema SQLite y el backend base en FastAPI)
- Cuenta de **Expo / EAS** (`npx eas-cli@latest`) para compilar la *Development Build* de Android

### Paso 1 — Clonar el repositorio

```bash
git clone https://github.com/<TU_USUARIO>/<TU_REPO>.git
cd Aplicación_economia
```

### Paso 2 — Instalación y ejecución del Frontend (`frontend/`)

```bash
cd frontend
npm install
```

> **Importante sobre Expo Go vs. Development Build:**
> Esta aplicación utiliza módulos nativos que no están completos en Expo Go estándar (**SQLCipher** en `expo-sqlite` y **Google Sign-In nativo**). Para probar todas las funciones reales (base cifrada y respaldo en Google Drive) debes compilar e instalar una **Development Build** de Android:

```bash
# 1. Iniciar sesión en Expo / EAS
npx eas-cli@latest login

# 2. Compilar el APK de desarrollo (perfil configurado en frontend/eas.json)
npx eas-cli@latest build --platform android --profile development

# 3. Instalar el APK generado en tu Android y levantar Metro
npx expo start --dev-client
```

#### Configuración de Google Cloud OAuth para Drive (Android)
Si compilas con tu propio keystore o proyecto de Google Cloud, configura en Google Cloud Console:
- **Package name Android:** `com.misfinanzas.personal` (definido en `frontend/app.json`)
- **API habilitada:** Google Drive API con scope `https://www.googleapis.com/auth/drive.appdata`
- **Credencial:** Cliente OAuth 2.0 de tipo **Android** asociado al **SHA-1** exacto del keystore con el que firma EAS (o tu keystore local). No se requiere `webClientId` ni secreto en el código del frontend.

Consulta todos los detalles técnicos de OAuth, SHA-1, SQLCipher y migración en [`docs/respaldo-y-seguridad.md`](docs/respaldo-y-seguridad.md).

### Paso 3 — Instalación y ejecución del Backend (`backend/`, opcional)

> **Nota:** la aplicación móvil funciona **100% offline-first** y no depende de este servidor. La carpeta `backend/` contiene actualmente el servicio base en FastAPI (`backend/main.py`) preparado para futuras extensiones.

#### Windows (PowerShell)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

#### Linux / macOS
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

También puedes iniciarlo con `fastapi dev main.py`. Al abrir `http://127.0.0.1:8000/` deberías ver:

```json
{
  "message": "API funcionando correctamente",
  "status": "ok"
}
```

### Paso 4 — Verificación y pruebas automatizadas

Ejecuta los siguientes comandos desde la carpeta `frontend/`:

```bash
# Verificación de tipos TypeScript
npx tsc --noEmit

# Linter de Expo / ESLint
npx expo lint

# Diagnóstico de dependencias y configuración Expo
npx expo-doctor

# Pruebas unitarias de reglas financieras y repositorios SQLite
npm run test:finance

# Pruebas de cifrado AES-256-GCM, migración v2 y seguridad de respaldos
npm run test:backup

# Pruebas unitarias de utilidades de dinero y calendario
node --experimental-strip-types --test tests/finance-utils.test.mjs

# Pruebas de integridad del esquema SQLite en Python
python -m unittest discover -s tests -p test_schema.py
```

Para comprobar que el bundle de Android empaqueta correctamente antes de generar un build:

```bash
npx expo export --platform android
```

---

## Estructura del proyecto

```text
Aplicación_economia/
├── frontend/                     # Aplicación móvil React Native + Expo (Android)
│   ├── App.tsx                   # Arranque, fuentes Inter, bloqueo de pantalla y DatabaseGate
│   ├── app.json                  # Configuración Expo, plugins nativos y package Android
│   ├── eas.json                  # Perfil EAS de Development Build (APK interno)
│   ├── package.json              # Dependencias y scripts de verificación/pruebas
│   ├── src/
│   │   ├── components/           # UI reutilizable, calendarios, modales y respaldo
│   │   ├── database/             # Esquema SQLite v1/v2, SQLCipher, triggers y seeds
│   │   ├── hooks/                # Estado global financiero y autenticación biométrica
│   │   ├── navigation/           # Stack navigator en tema oscuro
│   │   ├── repositories/         # Acceso transaccional a SQLite (movimientos, presupuestos, ahorros, sueldo)
│   │   ├── screens/              # Las 10 pantallas principales de la aplicación
│   │   ├── services/             # Reglas financieras en BigInt, cifrado AES-GCM y Google Drive
│   │   ├── theme/                # Tokens de color, tipografía, radios y espaciados
│   │   ├── types/                # Tipos de dominio, autenticación y navegación
│   │   └── utils/                # Aritmética de centavos, fechas, UUID y URIs
│   └── tests/                    # Suites de pruebas unitarias, integración y esquema SQLite
├── backend/                      # Servicio base opcional en Python + FastAPI
│   ├── main.py
│   └── requirements.txt
├── design/                       # Prototipos visuales de referencia exportados desde Stitch
└── docs/                         # Especificación y documentación técnica del proyecto
```

---

## Documentación técnica adicional

- [Especificación de Requisitos de Software — ERS v0.2](docs/Finanzas_Personales_ERS_v0.2.md)
- [Diseño y reglas de la base de datos SQLite](docs/base-de-datos.md)
- [Arquitectura de respaldo cifrado, SQLCipher y Google Drive](docs/respaldo-y-seguridad.md)
- [Implementación de Fases 4 y 5](docs/fases-4-5-implementacion.md)
- [Implementación de Fases 6 y 7](docs/fases-6-7-implementacion.md)
- [Hoja de ruta del proyecto](docs/roadmap.md)
