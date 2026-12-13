# Aplicación móvil de finanzas personales

Especificación de requisitos de software (ERS) · Versión 0.2 · 8 de diciembre de 2026 · Estado: borrador en levantamiento de requisitos

## 1. Visión y alcance

Desarrollar una aplicación móvil de uso individual que permita registrar ingresos y gastos, planificar la distribución del dinero y conocer el estado de los ahorros. La aplicación debe funcionar sin conexión a internet y disponer de respaldo automático en la nube para recuperar la información si el dispositivo se pierde, es robado, se cambia o se formatea.

- Usuario objetivo: el propietario del dispositivo. No habrá registro, cuentas propias de la aplicación ni inicio de sesión tradicional.
- Plataforma inicial: Android (confirmada). Moneda predeterminada: sol peruano (PEN / S/); también se admitirá seleccionar USD o EUR (RF-019). Los movimientos se registrarán manualmente; no se contempla integración bancaria automática en el alcance inicial.
- El documento distingue requisitos funcionales acordados, requisitos no funcionales preliminares y requisitos aplazados, descartados y pendientes de revisión.

## 2. Requerimientos funcionales

### 2.1. Acceso, movimientos y presupuesto

| ID | Requerimiento | Comportamiento esperado |
| --- | --- | --- |
| RF-001 | Autenticación del dispositivo | Desbloquear la aplicación mediante huella, rostro compatible o PIN/clave del dispositivo. No almacenar contraseñas ni datos biométricos propios. |
| RF-002 | Registro de gastos | Registrar manualmente monto, categoría, fecha y descripción opcional. Ejemplo: una gaseosa se clasifica como alimentación. |
| RF-003 | Registro de ingresos | Registrar manualmente monto, categoría, fecha y descripción opcional, incluyendo sueldo e ingresos externos. |
| RF-004 | Registro de sueldo | Ingresar el sueldo bruto y configurar manualmente los descuentos de AFP Integra, por porcentaje o importe, para obtener el sueldo neto. |
| RF-005 | Distribución del presupuesto | Asignar a cada rubro un monto fijo en la moneda configurada o un porcentaje de una base de ingresos definida. Admitir ambos modos en un mismo presupuesto. |

### 2.2. Seguimiento y recuperación

| ID | Requerimiento | Comportamiento esperado |
| --- | --- | --- |
| RF-006 | Dashboard financiero | Mostrar ahorros actuales, ingresos mensuales, gastos mensuales por categoría, saldo disponible y remanente del mes. |
| RF-007 | Edición de movimientos | Modificar los datos de ingresos y gastos existentes y actualizar los totales y saldos afectados. |
| RF-008 | Acumulación de saldo | Conservar el dinero no utilizado y trasladarlo al siguiente mes sin registrarlo como un nuevo ingreso. Mantener el historial mensual. |
| RF-009 | Respaldo automático | Guardar los datos localmente y generar respaldos en la nube cuando exista conexión y el sistema lo permita. Conservar el último respaldo válido si falla uno nuevo. |
| RF-010 | Restauración de datos | Recuperar los datos respaldados en un dispositivo nuevo o reinstalado, mediante una identidad de nube autorizada y un mecanismo seguro de recuperación. |

### 2.3. Funcionalidades adicionales aprobadas

| ID | Requerimiento | Comportamiento esperado |
| --- | --- | --- |
| RF-011 | Categorías personalizadas | Crear, renombrar y gestionar categorías de ingresos y gastos. Mantener la integridad del historial al modificar categorías. |
| RF-012 | Eliminación de movimientos | Eliminar ingresos o gastos erróneos previa confirmación; recalcular saldos, presupuestos e indicadores afectados. |
| RF-013 | Metas de ahorro | Crear y gestionar metas con nombre, importe objetivo y progreso; registrar aportes sin tratarlos como gastos de consumo. |
| RF-015 | Historial con filtros | Consultar ingresos y gastos históricos; filtrar por periodo, categoría y tipo de movimiento. |
| RF-019 | Configuración de moneda | Seleccionar PEN (S/), USD ($) o EUR (€); utilizar PEN por defecto. Aplicar la moneda a ingresos, gastos, presupuestos, metas y dashboard. |

Estado: 15 requisitos funcionales aprobados. Los detalles adicionales de comportamiento son propuestas de implementación sujetas a validación.

## 3. Reglas de negocio

Las siguientes reglas detallan la interpretación de los requisitos; la base porcentual definitiva y el tratamiento de los saldos por rubro quedan por confirmar.

- Sueldo neto = sueldo bruto − descuentos configurados. No aplicar tasas AFP fijas en el código ni duplicar el sueldo bruto y neto como ingresos independientes.
- El sueldo se registra al recibirlo; no se genera automáticamente cada mes.
- Asignación fija = monto indicado. Asignación porcentual = base de ingresos × porcentaje / 100. Se propone usar el sueldo neto mensual; queda por decidir si se incluyen otros ingresos.
- Asignar presupuesto no equivale a gastar. Los gastos reales deben descontarse de su categoría; los ahorros reservados no deben confundirse con consumo.
- Saldo final mensual = saldo inicial + ingresos netos registrados − gastos reales (considerando el alcance de las cuentas registradas). El saldo trasladado no es un nuevo ingreso.
- Validar montos, porcentajes y fechas; advertir durante la configuración si el presupuesto supera la base disponible (no implica alertas de consumo RF-016). Al editar o eliminar un movimiento, recalcular los periodos afectados.
- Moneda: guardar los importes con su código ISO 4217 (PEN, USD, EUR), propuesta técnica para permitir escalabilidad. Cambiar la preferencia de moneda no convierte ni cambia la moneda de movimientos históricos. No sumar monedas diferentes directamente; las reglas de cambio de moneda con datos existentes y de presentación de saldos quedan por definir. No se contemplan conversiones automáticas en el alcance actual.

### Ejemplo ilustrativo de asignación

Con una base de S/ 1,100: ahorro de alto rendimiento al 10% = S/ 110; alimentación al 20% = S/ 220; transporte fijo = S/ 80. Total asignado: S/ 410; sin asignar: S/ 690. Estos importes son ejemplos, no presupuestos reales aprobados.

## 4. Categorías y dashboard

| Ingresos (propuesta inicial) | Gastos (propuesta inicial) |
| --- | --- |
| Sueldo; ingresos externos | Alimentación; transporte |
| Bonificaciones; gratificaciones | Servicios; aporte al hogar |
| Ingresos extraordinarios; otros ingresos | Entretenimiento; compras personales |
|  | Salud; otros gastos |

Las categorías iniciales podrán personalizarse (RF-011). Los ahorros de alto rendimiento se contemplan como un rubro de asignación de presupuesto, separado del gasto real. El dashboard debe distinguir el total ahorrado, la asignación presupuestaria y los movimientos efectivos; se debe definir cómo registrar depósitos y retiros de ahorros.

## 5. Requerimientos no funcionales preliminares

| ID | Atributo | Requisito preliminar |
| --- | --- | --- |
| RNF-001 | Seguridad | Proteger el acceso; cifrar información financiera y respaldos con un esquema de recuperación seguro. |
| RNF-002 | Disponibilidad | Permitir registro, consulta y cálculo sin internet; reintentar respaldos cuando sea posible. |
| RNF-003 | Usabilidad | Interfaz sencilla, clara y rápida para el registro cotidiano. |
| RNF-004 | Persistencia | Conservar los datos al cerrar o reiniciar la aplicación. |
| RNF-005 | Mantenibilidad | Código modular, documentado y versionado con Git y GitHub. |
| RNF-006 | Integridad | Evitar duplicados, corrupción y pérdida de registros en operaciones de respaldo y restauración. |
| RNF-007 | Precisión | Gestionar moneda con dos decimales, preferiblemente en unidades monetarias menores enteras; definir el redondeo. |
| RNF-008 | Privacidad | Minimizar datos personales y evitar recopilar credenciales o biometría del usuario. |

## 6. Propuesta tecnológica

| Componente | Tecnología / estado |
| --- | --- |
| Plataforma | Android (confirmada). |
| Frontend móvil | React Native + Expo y TypeScript (propuesta inicial). |
| Backend | Python + FastAPI; alcance del servidor pendiente de definir. |
| Base local | SQLite; candidato para almacenamiento offline. |
| Autenticación | API nativa del dispositivo mediante Expo Local Authentication, sujeto a pruebas. |
| Diseño UI/UX | Figma o Google Stitch; herramienta por seleccionar. |
| Versionado | Git y GitHub (acordado). |

## 7. Arquitectura y respaldo

Enfoque propuesto: offline-first. La aplicación lee y escribe en SQLite y calcula los indicadores en el dispositivo. La nube conserva una copia recuperable de los datos; el registro cotidiano no depende de FastAPI ni de una conexión activa.

Flujo conceptual: aplicación móvil ↔ SQLite local → respaldo cifrado en nube → restauración autorizada → SQLite local.

| Alternativa | Consideraciones |
| --- | --- |
| Google Drive / Android Auto Backup | Candidato inicial para Android. Auto Backup es gestionado por el sistema y no garantiza una copia inmediata; una integración explícita con Drive es una alternativa distinta que requiere autorización de Google. |
| Supabase | Alternativa con PostgreSQL y lógica propia de sincronización, autenticación y control de acceso. |
| Firebase | Alternativa con Firestore y autenticación; requiere diseñar las reglas de acceso y el mecanismo de respaldo. |

La biometría solo autoriza el acceso local; no identifica al propietario ante la nube. Es necesario definir una identidad de respaldo y la recuperación de claves de cifrado sin depender únicamente del dispositivo perdido. Se propone mostrar la fecha del último respaldo exitoso. Android está confirmado; el proveedor, la frecuencia y la implementación de respaldo siguen pendientes.

## 8. Requisitos fuera del alcance aprobado

| ID | Funcionalidad | Estado y motivo |
| --- | --- | --- |
| RF-014 | Gestión de cuentas financieras | Descartado. No se gestionarán múltiples cuentas bancarias o de efectivo. |
| RF-016 | Alertas de presupuesto | Aplazado. No se implementarán por ahora las alertas de consumo. |
| RF-017 | Exportación CSV / Excel | Descartado. No es necesaria en el alcance actual. |
| RF-018 | Transferencias entre cuentas propias | Pendiente de revisión. Dependía de RF-014; no implementar sin validación expresa. |

Se conservan los identificadores históricos para trazabilidad. Las metas y los ahorros se gestionarán sin requerir un módulo de múltiples cuentas. Está pendiente precisar la forma de registrar aportes y retiros y su efecto sobre el saldo disponible.

## 9. Decisiones pendientes y próximos pasos

- Definir proveedor de respaldo, identidad de nube, cifrado y recuperación; precisar el papel del backend Python.
- Precisar la base de los porcentajes, descuentos salariales, registro de ahorros y reglas de acumulación mensual.
- Definir qué sucede al cambiar la moneda con movimientos existentes; no implementar conversiones automáticas sin aprobación.
- Resolver el RF-018 y definir criterios de aceptación, modelo de datos, pantallas y prototipos antes de implementar.

### Control de versiones y reutilización con IA

| Versión | Cambios |
| --- | --- |
| v0.1 | Levantamiento inicial: RF-001 a RF-010, RNF y propuestas RF-011 a RF-018. |
| v0.2 | Android confirmado; RF-011, RF-012, RF-013 y RF-015 aprobados; RF-014 y RF-017 descartados; RF-016 aplazado; RF-018 pendiente; RF-019 añadido. |

El archivo Markdown es la fuente principal para versionado y reutilización con IA. Conservar los identificadores, actualizar esta especificación ante nuevas decisiones y no tratar las propuestas técnicas o funcionalidades pendientes como aprobadas. No incorporar requisitos descartados ni aplazados sin autorización.
