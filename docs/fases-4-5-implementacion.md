# Fases 4 y 5 — Implementación

Estado: implementación local, pendiente de validación en un dispositivo Android físico. Complementa el modelo de [base-de-datos.md](base-de-datos.md) y conserva la trazabilidad del ERS v0.2.

Este documento registra el estado de las fases 4 y 5. El estado posterior de presupuestos, ahorros, sueldo detallado y dashboard figura en [fases-6-7-implementacion.md](fases-6-7-implementacion.md).

## Base de datos

- `frontend/src/database/schema.ts` define la migración v1 con las 14 tablas de dominio del modelo, claves foráneas, índices, restricciones y triggers de integridad. Los importes se guardan como enteros en centavos y los porcentajes como puntos básicos.
- `frontend/src/database/connection.ts` abre una sola conexión, habilita y verifica `foreign_keys`, usa WAL, aplica la migración y `PRAGMA user_version` en una transacción y ejecuta `foreign_key_check`. Las operaciones de repositorio se serializan para que ninguna consulta ajena entre en una transacción. Las migraciones futuras deben añadirse con versiones superiores, sin destruir datos.
- `frontend/src/database/seeds.ts` agrega PEN, USD y EUR, PEN como preferencia inicial y 14 categorías con UUID estables. La siembra es idempotente: no restablece la moneda elegida ni reactiva categorías archivadas. No se insertan movimientos ficticios.
- La base SQLite local **no está cifrada**. El cifrado y el respaldo quedan fuera de estas fases.

## Requerimientos implementados

| Requerimiento | Estado y ubicación |
| --- | --- |
| RF-002, RF-003 | Formularios de gasto e ingreso conectados a SQLite; permiten sueldo neto manual en la categoría Sueldo. `TransactionForm.tsx`, `services/finance.ts`, `repositories/movements.ts`. |
| RF-007 | Edición desde el historial; conserva UUID y `creado_en`, modifica `actualizado_en`. |
| RF-011 | Crear, editar, archivar y reactivar categorías; Sueldo protegido y tipo inmutable. `CategoriesScreen.tsx`, `repositories/categories.ts`. |
| RF-012 | Eliminación con confirmación y actualización posterior de las consultas. `HistoryScreen.tsx`. |
| RF-015 | Historial real con filtros combinables por mes, categoría y tipo; incluye categorías archivadas. `HistoryScreen.tsx`. |
| RF-019 | PEN/USD/EUR como moneda única; el cambio se bloquea cuando hay importes registrados, por servicio y trigger. `SettingsScreen.tsx`, `repositories/settings.ts`. |

El dashboard consulta ingresos, gastos, movimientos recientes y gastos por categoría del mes seleccionado. Saldo disponible, presupuestos, ahorros, metas y cálculo AFP siguen pendientes. Las pantallas de presupuesto y ahorro muestran datos de demostración etiquetados y no los mezclan con los indicadores reales. La inicialización de datos ocurre tras el desbloqueo nativo y antes de mostrar la navegación financiera.

## Verificación local

Desde `frontend/`:

```sh
npx tsc --noEmit
npx expo lint
npx expo-doctor
python -m unittest discover -s tests -p test_schema.py
node --experimental-strip-types --test tests/finance-utils.test.mjs
npx expo export --platform android
```

Las pruebas Python ejecutan el SQL de la migración contra SQLite del equipo y comprueban esquema, referencias, restricciones, semillas, persistencia en archivo, moneda, filtros y ciclo de movimientos. Las pruebas Node comprueban conversión exacta de centavos y validación de fechas. No sustituyen una prueba del módulo nativo de `expo-sqlite` dentro de Android.

## Prueba pendiente en Android físico

1. Instalar Expo Go compatible con el SDK del proyecto y activar huella, rostro seguro o credencial de desbloqueo en Android. Desde `frontend/`, ejecutar `npx expo start` y abrir el código QR.
2. Autenticarse. Verificar que aparece el dashboard solo tras el desbloqueo y que el cierre, segundo plano y bloqueo manual vuelven a bloquear la aplicación.
3. En Configuración, cambiar PEN a USD o EUR antes de registrar importes; cerrar y abrir la aplicación para comprobar persistencia.
4. Registrar un ingreso Sueldo de 1100.00 y un gasto de 2.50; comprobar totales del mes, gráfico y movimientos recientes. Rechazar 0, negativos y más de dos decimales.
5. Filtrar el historial por mes, tipo y categoría; editar el gasto a 3.00; cancelar una eliminación y comprobar que se conserva; luego confirmar y verificar los indicadores. Crear, renombrar, archivar y reactivar una categoría y comprobar que el historial conserva su movimiento.
6. Tras registrar un importe, comprobar que no puede cambiarse la moneda. Reiniciar y repetir consultas en modo avión.

La compatibilidad efectiva del diálogo de autenticación, SQLite nativo, ciclo de vida, navegación y persistencia tras reinicio requiere ese dispositivo. La biometría facial y su nivel de seguridad dependen del Android y del hardware; algunas modalidades pueden requerir una development build para probarse plenamente.
