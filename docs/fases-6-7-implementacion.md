# Fases 6 y 7 — Reglas financieras y dashboard

Estado: implementado en el frontend y validado con pruebas locales; pendiente la prueba de uso en Android físico. Complementa el [modelo de datos](base-de-datos.md) y el [ERS v0.2](Finanzas_Personales_ERS_v0.2.md). No se cambió el esquema: la migración v1 y sus 14 tablas se conservan, sin migración nueva ni reinicialización de datos.

## Reglas de negocio

- **RF-004, sueldo detallado:** el formulario registra bruto, AFP y descuentos fijos o porcentuales configurables. Cada porcentaje se calcula sobre el bruto en puntos básicos, redondeando cada descuento al centavo con mitad hacia arriba. El movimiento de ingreso guarda solamente el neto. Movimiento, detalle y descuentos se crean o editan en una transacción; la edición conserva el UUID y `creado_en`. Los sueldos netos manuales previos siguen siendo movimientos normales. Un sueldo con detalle se edita en el formulario especializado; al eliminarlo, las FK eliminan detalle y descuentos.
- **Ahorros generales y RF-013:** fondos y metas independientes, sin registros de ejemplo. Se crean, editan, archivan y reactivan. Aportes y retiros tienen historial y pueden corregirse o eliminarse con confirmación. Un aporte reserva saldo libre y un retiro lo devuelve; ninguno se duplica en `movimientos`. El saldo de cada fondo es aportes menos retiros; los ahorros generales solo se archivan con saldo final cero. Una meta puede archivarse conservando su saldo y volver a activarse. Las metas calculan acumulado, restante y cumplimiento sin guardar campos derivados. Pueden exceder el objetivo y reabrirse tras un retiro.
- **Consistencia de ahorros:** cada cambio se valida dentro de la transacción. Se evalúan los cierres diarios del fondo y el saldo disponible de las fechas afectadas y de aportes posteriores. Un cambio que produzca saldo histórico negativo en un fondo o empeore un saldo disponible negativo en una fecha de aporte se revierte. Las correcciones de ingresos o gastos pueden dejar saldo disponible negativo; se muestra ese valor y se rechazan nuevos aportes que no tengan cobertura. Operaciones del mismo día se evalúan por su cierre diario.
- **RF-005, presupuestos:** cabecera mensual y reglas para gastos, ahorros generales y metas. Cada regla fija almacena centavos; cada regla porcentual almacena puntos básicos. El porcentaje usa solo ingresos netos del mes y se recalcula al consultar el presupuesto, incluso tras editar o eliminar ingresos. La ejecución de gasto proviene de gastos reales de esa categoría; la de ahorro es aporte neto mensual. La diferencia y el porcentaje de utilización se calculan al consultar, admitiendo exceso, aporte neto negativo o meta sobrecumplida. Una regla no mueve ni reserva dinero. Se puede copiar el mes anterior con UUID nuevos, sin destinos archivados; reemplazar reglas existentes requiere confirmación. El formulario advierte si el plan supera ingresos o el 100% de base porcentual.
- **RF-006 y RF-008, dashboard y arrastre:** el saldo del mes anterior se obtiene del historial hasta el inicio del periodo. Sobrante del mes = ingresos − gastos − aportes netos. Saldo disponible al cierre = saldo anterior + sobrante = ingresos acumulados − gastos acumulados − ahorros acumulados. Los retiros de ahorro no se convierten en ingresos. Las asignaciones presupuestarias no se descuentan del saldo. Los meses históricos excluyen operaciones posteriores y el mes actual se limita a la fecha local de hoy. El dashboard muestra valores reales de ingresos, gastos, categorías, saldos, ahorros, presupuesto, metas y actividad reciente en las tarjetas y el gráfico que ya existían.

## Código y arquitectura

- `frontend/src/services/financialRules.ts`: fórmulas puras de sueldo, redondeo, asignaciones, acumulación y validación cronológica.
- `frontend/src/repositories/ledger.ts`: consulta unificada de ingresos, gastos y operaciones de ahorro para saldo y actividad reciente.
- `frontend/src/repositories/salary.ts`, `savings.ts`, `budgets.ts`: persistencia y consultas transaccionales. Los servicios correspondientes validan entradas antes de guardar.
- `SalaryScreen.tsx`, `SavingsScreen.tsx`, `BudgetScreen.tsx` y `DashboardScreen.tsx`: pantallas conectadas a SQLite; `HistoryScreen.tsx` envía sueldos detallados al editor especializado. Los datos ficticios de estas pantallas se eliminaron.
- Las operaciones siguen usando la conexión SQLite única, serializada y con FK verificadas. Los importes persistidos son `INTEGER`; no se guardan saldos, avances ni totales derivados.

## Comprobaciones locales

Desde `frontend/`:

```sh
npx tsc --noEmit
npx expo lint
npx expo-doctor
npm run test:finance
python -m unittest discover -s tests -p test_schema.py
node --experimental-strip-types --test tests/finance-utils.test.mjs
npx expo export --platform android
```

`test:finance` compila los módulos TypeScript a una carpeta temporal ignorada por Git. Una prueba ejecuta las fórmulas puras; otra ejecuta los repositorios reales con una base SQLite aislada mediante el adaptador de SQLite de Node. Comprueba migración, sueldo y descuentos, actualización, cascada, aportes y retiros, rechazo de operaciones inválidas, presupuesto y copia, bloqueo de moneda y saldo negativo tras eliminar un ingreso. Las pruebas de esquema y utilidades de fases anteriores también se mantienen. Este adaptador no sustituye al módulo nativo de Expo en Android.

La prueba integrada utiliza `node:sqlite`, disponible en Node 22; en esa versión el módulo aún muestra una advertencia de API experimental.

## Prueba pendiente en Android físico

Ejecutar `npx expo start` desde `frontend/`, abrir con Expo Go compatible con el SDK e iniciar sesión mediante la seguridad del dispositivo. Verificar, sin conexión a internet:

1. Registrar sueldo bruto con descuentos fijos y porcentuales; confirmar el neto en historial y dashboard, editarlo y eliminarlo.
2. Crear fondo y meta; aportar y retirar, editar y eliminar operaciones, probar errores por saldo insuficiente y archivar un fondo con saldo cero.
3. Crear reglas fijas y porcentuales para los tres destinos, modificar un ingreso y comprobar el recálculo. Copiar un presupuesto y confirmar el reemplazo.
4. Cambiar de mes en el dashboard y comprobar el saldo anterior, el sobrante, las metas, la actividad reciente y la exclusión de operaciones futuras. Verificar persistencia tras cerrar y abrir la aplicación, bloqueo al segundo plano y consultas en modo avión.

El cifrado de SQLite, respaldo, integración con FastAPI, conversión de divisas y alertas siguen fuera de alcance. No se añadieron dependencias ni se modificó el backend o los archivos exportados de Stitch.
