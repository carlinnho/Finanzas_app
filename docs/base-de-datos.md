# Diseño de base de datos — Mis Finanzas

Versión 1.0 del modelo para fases 4 y 5 · 8 de diciembre de 2026

Este documento complementa `docs/Finanzas_Personales_ERS_v0.2.md` y prevalece en las decisiones del modelo aprobadas posteriormente: UUID, tabla unificada de movimientos, moneda única, todos los ingresos netos como base porcentual, ahorros generales y metas independientes, copia opcional del presupuesto anterior. No cambia el alcance de RF descartados o aplazados. Las reglas operativas adicionales que se explicitan aquí son decisiones técnicas propuestas para implementar el alcance sin inconsistencias; las funcionalidades de fases posteriores no se deben activar ahora.

La implementación de las fases 4 y 5 y sus pruebas se documentan en [fases-4-5-implementacion.md](fases-4-5-implementacion.md).
La implementación posterior de las reglas financieras y el dashboard se documenta en [fases-6-7-implementacion.md](fases-6-7-implementacion.md). El esquema de 14 tablas no requirió cambios.

## 1. Convenciones

- SQLite local mediante `expo-sqlite`, React Native + Expo + TypeScript, Android. Sin dependencia de FastAPI, internet o nube para las fases 4 y 5.
- 14 tablas de dominio; PK de entidades `TEXT NOT NULL` con UUID v4, excepto `monedas.codigo` (ISO 4217) y `configuracion.id` (singleton INTEGER = 1). Las tablas de extensión 1:0..1 utilizan la PK de su entidad principal.
- `INTEGER` para dinero en unidades menores (centavos en PEN/USD/EUR); 2.50 = 250. No usar REAL para importes. Validar enteros seguros en JS y SQLite y evitar desbordamientos de acumulaciones. Porcentajes en puntos básicos: 10% = 1000, 1.5% = 150; rango 0–10000. Redondear al centavo, mitad hacia arriba, para cada descuento o asignación calculada; implementar aritmética exacta de enteros, sin multiplicaciones flotantes no controladas.
- `fecha` y `fecha_objetivo`: fecha civil local `YYYY-MM-DD`; validar fecha real en aplicación. `creado_en`, `actualizado_en`, `ultimo_respaldo`: ISO 8601 UTC. `actualizado_en` se modifica al editar. No derivar la fecha civil local recortando un timestamp UTC.
- Booleanos INTEGER con CHECK IN (0,1). Las columnas son NOT NULL salvo las expresamente marcadas como opcionales. Usar CHECK para dominios, valores y tipos de almacenamiento monetario (por ejemplo `typeof(...) = 'integer'`) o mecanismo equivalente compatible. Definir índices, claves candidatas y FK explícitas.
- En adelante, `auditoría` = `creado_en TEXT`, `actualizado_en TEXT`. No se almacenan biometría, contraseñas, usuarios, cuentas bancarias, tasas de cambio, saldos derivados ni estadísticas.

## 2. Diccionario de datos (14 tablas)

### 01. monedas
| Campo | Tipo | Restricción |
|---|---|---|
| codigo | TEXT | PK, PEN/USD/EUR en semillas |
| nombre | TEXT | NOT NULL |
| simbolo | TEXT | NOT NULL |

### 02. configuracion
| Campo | Tipo | Restricción |
|---|---|---|
| id | INTEGER | PK, CHECK id = 1 |
| moneda_codigo | TEXT | FK monedas.codigo, default PEN |
| respaldo_automatico | INTEGER | 0/1, default 0 |
| ultimo_respaldo | TEXT | NULL; no simular respaldo exitoso |

### 03. categorias
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| nombre | TEXT | no vacío |
| tipo | TEXT | ingreso/gasto |
| icono | TEXT | identificador del set de iconos existente |
| color | TEXT | hexadecimal válido |
| codigo_sistema | TEXT | NULL, UNIQUE; SUELDO reservado |
| activo | INTEGER | 0/1, default 1 |
| creado_en, actualizado_en | TEXT | auditoría |

UNIQUE(tipo, nombre COLLATE NOCASE), con normalización de espacios y comprobación adicional Unicode sin distinción de mayúsculas en la aplicación (SQLite NOCASE no cubre todos los caracteres). El tipo no cambia después de crear la categoría. Proteger la categoría SUELDO contra eliminación/desactivación; su nombre puede editarse. Los códigos de sistema no se modifican. Categorías referenciadas se archivan (`activo=0`), sin perder historial. Una categoría archivada puede reactivarse; no se ofrece en nuevos movimientos.

### 04. movimientos
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| categoria_id | TEXT | FK categorias.id |
| monto_centavos | INTEGER | mayor que 0 |
| descripcion | TEXT | NULL |
| fecha | TEXT | fecha civil local |
| creado_en, actualizado_en | TEXT | auditoría |

El tipo se obtiene de categorias.tipo; no se duplica. La moneda se obtiene de configuracion. Un sueldo es un ingreso por categoría SUELDO. Fase 5: admitir registro manual del neto recibido sin detalle salarial; la pantalla de sueldo bruto sigue pendiente de RF-004. No registrar bruto y neto como dos ingresos. Si existen detalles salariales, la edición genérica no puede modificar monto/categoría sin actualizar detalles y descuentos atómicamente; su lógica pertenece a RF-004.

### 05. detalles_sueldo
| Campo | Tipo | Restricción |
|---|---|---|
| movimiento_id | TEXT | PK y FK movimientos.id |
| sueldo_bruto_centavos | INTEGER | mayor que 0 |
| afp | TEXT | NULL, nombre informado, no tasa fija |

Solo para categoría SUELDO. Relación 1:0..1 con movimientos.

### 06. descuentos_sueldo
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| movimiento_id | TEXT | FK detalles_sueldo.movimiento_id |
| concepto | TEXT | no vacío |
| tipo_calculo | TEXT | fijo/porcentaje |
| valor | INTEGER | centavos si fijo; puntos básicos si porcentaje |

`valor >= 0`; porcentaje <= 10000. Cada porcentaje se aplica al bruto para esta propuesta; monto calculado no se duplica. Si la boleta difiere, permitir ingresar descuento fijo real. El neto efectivo en movimientos debe coincidir con bruto menos descuentos calculados y ser positivo. Guardar/editar los tres conjuntos en transacción al desarrollar RF-004. No codificar tasas AFP vigentes.

### 07. presupuestos
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| anio | INTEGER | 1–9999 |
| mes | INTEGER | 1–12 |
| creado_en, actualizado_en | TEXT | auditoría |

UNIQUE(anio,mes). Cabecera mensual para asignaciones; ninguna moneda adicional.

### 08. presupuestos_gasto
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| presupuesto_id | TEXT | FK presupuestos.id |
| categoria_id | TEXT | FK categorias.id, solo gasto |
| tipo_asignacion | TEXT | fijo/porcentaje |
| valor | INTEGER | centavos o puntos básicos, >=0; porcentaje <=10000 |
| creado_en, actualizado_en | TEXT | auditoría |

UNIQUE(presupuesto_id,categoria_id).

### 09. ahorros_generales
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| nombre | TEXT | no vacío |
| descripcion | TEXT | NULL |
| icono | TEXT | NOT NULL |
| color | TEXT | NOT NULL |
| activo | INTEGER | 0/1, default 1 |
| creado_en, actualizado_en | TEXT | auditoría |

Fondos virtuales de alto rendimiento o emergencia, no cuentas bancarias; sin monto objetivo.

### 10. movimientos_ahorro_general
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| ahorro_general_id | TEXT | FK ahorros_generales.id |
| tipo | TEXT | aporte/retiro |
| monto_centavos | INTEGER | mayor que 0 |
| descripcion | TEXT | NULL |
| fecha | TEXT | fecha civil local |
| creado_en, actualizado_en | TEXT | auditoría |

### 11. metas_ahorro
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| nombre | TEXT | no vacío |
| descripcion | TEXT | NULL |
| monto_objetivo_centavos | INTEGER | mayor que 0 |
| fecha_objetivo | TEXT | NULL |
| icono | TEXT | NOT NULL |
| color | TEXT | NOT NULL |
| activo | INTEGER | 0/1, default 1 |
| creado_en, actualizado_en | TEXT | auditoría |

La meta alcanzada se calcula por saldo >= objetivo, sin persistir estado derivado.

### 12. movimientos_meta
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| meta_id | TEXT | FK metas_ahorro.id |
| tipo | TEXT | aporte/retiro |
| monto_centavos | INTEGER | mayor que 0 |
| descripcion | TEXT | NULL |
| fecha | TEXT | fecha civil local |
| creado_en, actualizado_en | TEXT | auditoría |

### 13. presupuestos_ahorro_general
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| presupuesto_id | TEXT | FK presupuestos.id |
| ahorro_general_id | TEXT | FK ahorros_generales.id |
| tipo_asignacion | TEXT | fijo/porcentaje |
| valor | INTEGER | centavos o puntos básicos, >=0; porcentaje <=10000 |
| creado_en, actualizado_en | TEXT | auditoría |

UNIQUE(presupuesto_id,ahorro_general_id).

### 14. presupuestos_metas
| Campo | Tipo | Restricción |
|---|---|---|
| id | TEXT | PK UUID |
| presupuesto_id | TEXT | FK presupuestos.id |
| meta_id | TEXT | FK metas_ahorro.id |
| tipo_asignacion | TEXT | fijo/porcentaje |
| valor | INTEGER | centavos o puntos básicos, >=0; porcentaje <=10000 |
| creado_en, actualizado_en | TEXT | auditoría |

UNIQUE(presupuesto_id,meta_id).

## 3. Relaciones y acciones referenciales

```mermaid
erDiagram
    MONEDAS ||--o| CONFIGURACION : seleccionada
    CATEGORIAS ||--o{ MOVIMIENTOS : clasifica
    MOVIMIENTOS ||--o| DETALLES_SUELDO : amplía
    DETALLES_SUELDO ||--o{ DESCUENTOS_SUELDO : contiene
    PRESUPUESTOS ||--o{ PRESUPUESTOS_GASTO : asigna
    CATEGORIAS ||--o{ PRESUPUESTOS_GASTO : recibe
    PRESUPUESTOS ||--o{ PRESUPUESTOS_AHORRO_GENERAL : asigna
    AHORROS_GENERALES ||--o{ PRESUPUESTOS_AHORRO_GENERAL : recibe
    AHORROS_GENERALES ||--o{ MOVIMIENTOS_AHORRO_GENERAL : registra
    PRESUPUESTOS ||--o{ PRESUPUESTOS_METAS : asigna
    METAS_AHORRO ||--o{ PRESUPUESTOS_METAS : recibe
    METAS_AHORRO ||--o{ MOVIMIENTOS_META : registra
```

ON DELETE CASCADE únicamente para detalles_sueldo desde movimientos, descuentos_sueldo desde detalles_sueldo y las tres asignaciones desde presupuestos. ON DELETE RESTRICT para categorías, monedas y fondos/metas con registros dependientes. No borrar historial por archivar una categoría o fondo. IDs inmutables. Los fondos/metas con saldo o historial no se borran físicamente; su gestión queda para fase posterior.

Enforce reglas entre tablas con servicios transaccionales y, cuando sea posible, triggers de integridad (por ejemplo categoría gasto en presupuestos_gasto, categoría SUELDO en detalles_sueldo, protección de tipo/código de sistema, bloqueo de cambio de moneda). No usar CHECK con subconsultas. Crear índices en FK y en movimientos(fecha), movimientos(categoria_id,fecha), movimientos_ahorro_general(ahorro_general_id,fecha), movimientos_meta(meta_id,fecha) y descuentos_sueldo(movimiento_id); evitar duplicar índices de PK/UNIQUE.

## 4. Moneda única

PEN por defecto; USD y EUR disponibles en una instalación sin importes registrados. Solo `configuracion.moneda_codigo` referencia monedas; ningún importe requiere moneda propia. Esto sustituye la propuesta anterior de guardar códigos de moneda por movimiento y evita mezclas. Como decisión técnica conservadora, bloquear el cambio de moneda cuando existan movimientos, asignaciones presupuestarias de cualquier tipo, movimientos de ahorro o metas con importe objetivo (incluidas archivadas). Permitir cambio si no hay importes registrados; cabeceras vacías/categorías/fondos sin importe no bloquean. Aplicar validación en servicio y trigger sobre configuración; impedir borrar el singleton para evitar elusión. No convertir ni reinterpretar montos históricos. No añadir opción de borrar todos los datos para cambiar moneda. El respaldo futuro deberá incluir la configuración junto con todos los datos.

## 5. Reglas financieras para las fases posteriores

- Ingresos mensuales = suma de movimientos cuya categoría es ingreso; gastos = suma de los de gasto, incluso si la categoría está archivada. Saldo total acumulado = ingresos − gastos. Saldo de ahorro = aportes − retiros de ambos módulos. Saldo libre = saldo total − saldo de ahorro. El sobrante del mes = ingresos − gastos − aportes netos; el saldo libre anterior se arrastra sin crear ingresos ficticios. El dashboard de un mes histórico debe calcular los acumulados hasta el cierre de ese periodo, no incluir meses futuros.
- Un presupuesto es una planificación, no movimiento real. Fijo: valor en centavos. Porcentaje: todos los ingresos netos del mes (incluye ingresos externos, excluye saldo anterior y retiros de ahorros) × puntos básicos / 10000. Copiar mes anterior opcionalmente: copiar reglas/asignaciones válidas con UUID nuevos, no gastos ni ahorros reales; no sobrescribir sin confirmación. No generar movimientos automáticos.
- Ahorros generales y metas tienen movimientos separados. Aporte reserva saldo libre; retiro devuelve dinero al saldo libre; ninguno es un gasto ni un nuevo ingreso. Registrar un gasto real aparte cuando se usa dinero para comprar algo. Validar fondos disponibles y no permitir retiro superior al saldo del fondo; precisar política de ediciones retroactivas cuando se implemente el módulo. Nunca crear movimientos duplicados al aportar o retirar. No hay transferencias bancarias RF-018.
- No materializar saldo, total mensual, avance ni monto calculado de descuento en tablas. El neto registrado en movimientos es el importe efectivo del ingreso, coherente con el detalle cuando exista. Separación de dependencias: atributos de moneda, categoría, metas y reglas viven en sus propias tablas, con claves candidatas definidas. Las restricciones entre filas requieren transacciones; la 3FN por sí sola no las garantiza.

## 6. Inicialización y persistencia (fase 4)

Crear las 14 tablas con migraciones versionadas (por ejemplo `PRAGMA user_version`), atómicas, no destructivas, con orden de dependencias correcto. Crear y actualizar versión en la misma transacción. Activar `PRAGMA foreign_keys = ON` en cada conexión antes de transacciones, verificar valor 1, considerar `journal_mode = WAL`. Las transacciones exclusivas de algunas versiones de expo-sqlite abren otra conexión y no heredan PRAGMA; utilizar una conexión con FK verificadas y serializar operaciones si corresponde. No desactivar FK para pasar pruebas. Consultas con parámetros; no interpolar entradas de usuario en SQL. Usar migraciones/semillas idempotentes; no reactivar categorías archivadas, ni sobreescribir datos o preferencias al reiniciar.

Semillas: monedas PEN (S/), USD ($), EUR (€); configuración singleton PEN; categorías de ingreso Sueldo (SUELDO), Ingreso externo, Bonificaciones, Gratificaciones, Ingresos extraordinarios, Otros ingresos; categorías de gasto Alimentación, Transporte, Servicios, Entretenimiento, Compras personales, Salud, Aporte al hogar, Otros gastos. UUID estables y códigos de sistema consistentes para semillas. Sin movimientos, presupuestos, metas o ahorros ficticios persistidos.

Organización sugerida, adaptar a la existente: `frontend/src/database/` (conexión, migrations, seeds), `repositories/`, `services/`, `types/`, `hooks/`, `utils/` (dinero y fechas). Inicializar tras desbloqueo antes de mostrar pantallas financieras; estados carga/error/reintento; no exponer datos antes de autenticación. No tocar backend ni diseño exportado. SQLite normal no implica cifrado de base de datos; SQLCipher y recuperación de claves se deberán evaluar con la fase de seguridad/respaldo (puede requerir development build). Usar datos ficticios para pruebas mientras no exista cifrado y respaldo probado.

## 7. Alcance de fase 5

RF-002 y RF-003 (crear gastos e ingresos, sueldo neto manual opcional), RF-007 (editar), RF-011 (categorías personalizadas, renombrar, archivar/reactivar), RF-012 (eliminar con confirmación), RF-015 (historial y filtros por fecha, categoría y tipo). RF-019 parcial: moneda global y bloqueo seguro del cambio. Consultas de resumen para refrescar movimientos recientes e indicadores de ingresos/gastos que ya existan, sin implementar presupuestos, ahorros o dashboard completo. Mantener las demás pantallas como prototipos claramente identificados; no mezclar cifras ficticias con cifras reales. No implementar RF-004 cálculo bruto/AFP, RF-005, RF-006 completo, RF-008 completo, RF-009/010, RF-013, RF-016, RF-017, RF-018 ni RF-014. No conectar backend.

Validaciones UI/servicio: monto positivo con máximo dos decimales, convertir desde cadena a entero sin parseFloat para persistir; categoría del tipo correcto y activa para nuevos registros; fecha válida, descripción opcional; proteger contra dobles envíos. Editar movimiento conservando UUID y fecha de creación, cambiar categoría dentro del mismo tipo, conservar referencias archivadas existentes o elegir una activa; tras guardar/eliminar refrescar pantallas afectadas y filtros. Al eliminar confirmar explícitamente; si falla operación mantener datos y avisar. Filtros combinables, orden fecha DESC, creado_en DESC, id DESC; incluir categorías archivadas en el historial. No crear cuentas ni lógica de transferencias.

## 8. Pruebas mínimas

- Migración desde base vacía, segunda apertura sin duplicados, preservación de datos y preferencias; 14 tablas de dominio; foreign_keys=1 y foreign_key_check sin filas.
- Registrar ingreso 1100.00 (110000) y gasto 2.50 (250), consultar totales 1100.00/2.50 y persistencia tras reinicio; rechazar cero, negativos, más de dos decimales y datos inválidos.
- Editar 2.50 a 3.00; borrar con confirmación y verificar actualización de totales; cancelar borrado conserva registro.
- Crear/renombrar/archivar/reactivar categoría, rechazar duplicados y tipo incorrecto, conservar historial y filtros; validar integridad de FK y cascadas con pruebas aisladas.
- PEN predeterminado; antes de datos elegir USD/EUR y conservar al reiniciar; bloquear cambio con importes registrados, incluidas metas y asignaciones futuras. No renombrar monedas históricas.
- Verificar consultas parametrizadas, fallos transaccionales, navegación sin regresiones, autenticación no evadible, modo avión y reinicio en Android físico.
- Ejecutar `npx tsc --noEmit`, `npx expo-doctor` y tests existentes; informar pruebas realmente ejecutadas vs pendientes de dispositivo. No asegurar que Expo Go, cifrado ni respaldo han sido probados si no se hicieron.

## Referencias técnicas
- https://docs.expo.dev/versions/latest/sdk/sqlite/ (consultar también versión del SDK instalado).
- https://sqlite.org/foreignkeys.html
- https://docs.expo.dev/versions/latest/sdk/crypto/ (UUID si no existe utilidad compatible).
