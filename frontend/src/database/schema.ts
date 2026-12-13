// Version 1 is append-only. Future schema changes belong in new migrations.
export const SCHEMA_V1 = `
CREATE TABLE monedas (
  codigo TEXT PRIMARY KEY NOT NULL CHECK(codigo IN ('PEN','USD','EUR')),
  nombre TEXT NOT NULL CHECK(length(trim(nombre)) > 0),
  simbolo TEXT NOT NULL CHECK(length(simbolo) > 0)
);
CREATE TABLE configuracion (
  id INTEGER PRIMARY KEY NOT NULL CHECK(id = 1),
  moneda_codigo TEXT NOT NULL DEFAULT 'PEN' REFERENCES monedas(codigo) ON DELETE RESTRICT,
  respaldo_automatico INTEGER NOT NULL DEFAULT 0 CHECK(respaldo_automatico IN (0,1)),
  ultimo_respaldo TEXT
);
CREATE TABLE categorias (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL CHECK(length(trim(nombre)) > 0 AND nombre = trim(nombre)),
  tipo TEXT NOT NULL CHECK(tipo IN ('ingreso','gasto')),
  icono TEXT NOT NULL CHECK(length(trim(icono)) > 0),
  color TEXT NOT NULL CHECK(length(color) = 7 AND color GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  codigo_sistema TEXT UNIQUE CHECK(codigo_sistema IS NULL OR (codigo_sistema = 'SUELDO' AND tipo = 'ingreso')),
  activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  UNIQUE(tipo, nombre COLLATE NOCASE)
);
CREATE TABLE movimientos (
  id TEXT PRIMARY KEY NOT NULL,
  categoria_id TEXT NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  monto_centavos INTEGER NOT NULL CHECK(typeof(monto_centavos) = 'integer' AND monto_centavos > 0 AND monto_centavos <= 9007199254740991),
  descripcion TEXT,
  fecha TEXT NOT NULL CHECK(length(fecha) = 10 AND substr(fecha,5,1) = '-' AND substr(fecha,8,1) = '-'),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
CREATE TABLE detalles_sueldo (
  movimiento_id TEXT PRIMARY KEY NOT NULL REFERENCES movimientos(id) ON DELETE CASCADE,
  sueldo_bruto_centavos INTEGER NOT NULL CHECK(typeof(sueldo_bruto_centavos) = 'integer' AND sueldo_bruto_centavos > 0 AND sueldo_bruto_centavos <= 9007199254740991),
  afp TEXT
);
CREATE TABLE descuentos_sueldo (
  id TEXT PRIMARY KEY NOT NULL,
  movimiento_id TEXT NOT NULL REFERENCES detalles_sueldo(movimiento_id) ON DELETE CASCADE,
  concepto TEXT NOT NULL CHECK(length(trim(concepto)) > 0),
  tipo_calculo TEXT NOT NULL CHECK(tipo_calculo IN ('fijo','porcentaje')),
  valor INTEGER NOT NULL CHECK(typeof(valor) = 'integer' AND valor >= 0 AND valor <= 9007199254740991 AND (tipo_calculo != 'porcentaje' OR valor <= 10000))
);
CREATE TABLE presupuestos (
  id TEXT PRIMARY KEY NOT NULL,
  anio INTEGER NOT NULL CHECK(typeof(anio) = 'integer' AND anio BETWEEN 1 AND 9999),
  mes INTEGER NOT NULL CHECK(typeof(mes) = 'integer' AND mes BETWEEN 1 AND 12),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  UNIQUE(anio, mes)
);
CREATE TABLE presupuestos_gasto (
  id TEXT PRIMARY KEY NOT NULL,
  presupuesto_id TEXT NOT NULL REFERENCES presupuestos(id) ON DELETE CASCADE,
  categoria_id TEXT NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  tipo_asignacion TEXT NOT NULL CHECK(tipo_asignacion IN ('fijo','porcentaje')),
  valor INTEGER NOT NULL CHECK(typeof(valor) = 'integer' AND valor >= 0 AND valor <= 9007199254740991 AND (tipo_asignacion != 'porcentaje' OR valor <= 10000)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  UNIQUE(presupuesto_id, categoria_id)
);
CREATE TABLE ahorros_generales (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL CHECK(length(trim(nombre)) > 0),
  descripcion TEXT,
  icono TEXT NOT NULL CHECK(length(trim(icono)) > 0),
  color TEXT NOT NULL CHECK(length(color) = 7 AND color GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
CREATE TABLE movimientos_ahorro_general (
  id TEXT PRIMARY KEY NOT NULL,
  ahorro_general_id TEXT NOT NULL REFERENCES ahorros_generales(id) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK(tipo IN ('aporte','retiro')),
  monto_centavos INTEGER NOT NULL CHECK(typeof(monto_centavos) = 'integer' AND monto_centavos > 0 AND monto_centavos <= 9007199254740991),
  descripcion TEXT,
  fecha TEXT NOT NULL CHECK(length(fecha) = 10 AND substr(fecha,5,1) = '-' AND substr(fecha,8,1) = '-'),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
CREATE TABLE metas_ahorro (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL CHECK(length(trim(nombre)) > 0),
  descripcion TEXT,
  monto_objetivo_centavos INTEGER NOT NULL CHECK(typeof(monto_objetivo_centavos) = 'integer' AND monto_objetivo_centavos > 0 AND monto_objetivo_centavos <= 9007199254740991),
  fecha_objetivo TEXT CHECK(fecha_objetivo IS NULL OR (length(fecha_objetivo) = 10 AND substr(fecha_objetivo,5,1) = '-' AND substr(fecha_objetivo,8,1) = '-')),
  icono TEXT NOT NULL CHECK(length(trim(icono)) > 0),
  color TEXT NOT NULL CHECK(length(color) = 7 AND color GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
  activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
CREATE TABLE movimientos_meta (
  id TEXT PRIMARY KEY NOT NULL,
  meta_id TEXT NOT NULL REFERENCES metas_ahorro(id) ON DELETE RESTRICT,
  tipo TEXT NOT NULL CHECK(tipo IN ('aporte','retiro')),
  monto_centavos INTEGER NOT NULL CHECK(typeof(monto_centavos) = 'integer' AND monto_centavos > 0 AND monto_centavos <= 9007199254740991),
  descripcion TEXT,
  fecha TEXT NOT NULL CHECK(length(fecha) = 10 AND substr(fecha,5,1) = '-' AND substr(fecha,8,1) = '-'),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
CREATE TABLE presupuestos_ahorro_general (
  id TEXT PRIMARY KEY NOT NULL,
  presupuesto_id TEXT NOT NULL REFERENCES presupuestos(id) ON DELETE CASCADE,
  ahorro_general_id TEXT NOT NULL REFERENCES ahorros_generales(id) ON DELETE RESTRICT,
  tipo_asignacion TEXT NOT NULL CHECK(tipo_asignacion IN ('fijo','porcentaje')),
  valor INTEGER NOT NULL CHECK(typeof(valor) = 'integer' AND valor >= 0 AND valor <= 9007199254740991 AND (tipo_asignacion != 'porcentaje' OR valor <= 10000)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  UNIQUE(presupuesto_id, ahorro_general_id)
);
CREATE TABLE presupuestos_metas (
  id TEXT PRIMARY KEY NOT NULL,
  presupuesto_id TEXT NOT NULL REFERENCES presupuestos(id) ON DELETE CASCADE,
  meta_id TEXT NOT NULL REFERENCES metas_ahorro(id) ON DELETE RESTRICT,
  tipo_asignacion TEXT NOT NULL CHECK(tipo_asignacion IN ('fijo','porcentaje')),
  valor INTEGER NOT NULL CHECK(typeof(valor) = 'integer' AND valor >= 0 AND valor <= 9007199254740991 AND (tipo_asignacion != 'porcentaje' OR valor <= 10000)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  UNIQUE(presupuesto_id, meta_id)
);
CREATE INDEX idx_movimientos_fecha ON movimientos(fecha DESC, creado_en DESC, id DESC);
CREATE INDEX idx_movimientos_categoria_fecha ON movimientos(categoria_id, fecha DESC);
CREATE INDEX idx_descuentos_movimiento ON descuentos_sueldo(movimiento_id);
CREATE INDEX idx_presupuestos_gasto_categoria ON presupuestos_gasto(categoria_id);
CREATE INDEX idx_ahorro_general_fecha ON movimientos_ahorro_general(ahorro_general_id, fecha DESC);
CREATE INDEX idx_meta_fecha ON movimientos_meta(meta_id, fecha DESC);
CREATE INDEX idx_presupuestos_ahorro_general_fondo ON presupuestos_ahorro_general(ahorro_general_id);
CREATE INDEX idx_presupuestos_metas_meta ON presupuestos_metas(meta_id);
CREATE TRIGGER proteger_configuracion_borrado BEFORE DELETE ON configuracion BEGIN
  SELECT RAISE(ABORT, 'No se puede eliminar la configuracion');
END;
CREATE TRIGGER bloquear_cambio_moneda BEFORE UPDATE OF moneda_codigo ON configuracion
WHEN NEW.moneda_codigo != OLD.moneda_codigo AND (
  EXISTS(SELECT 1 FROM movimientos) OR EXISTS(SELECT 1 FROM presupuestos_gasto)
  OR EXISTS(SELECT 1 FROM presupuestos_ahorro_general) OR EXISTS(SELECT 1 FROM presupuestos_metas)
  OR EXISTS(SELECT 1 FROM movimientos_ahorro_general) OR EXISTS(SELECT 1 FROM movimientos_meta)
  OR EXISTS(SELECT 1 FROM metas_ahorro)
) BEGIN SELECT RAISE(ABORT, 'La moneda esta bloqueada por importes registrados'); END;
CREATE TRIGGER categoria_tipo_inmutable BEFORE UPDATE OF tipo ON categorias WHEN NEW.tipo != OLD.tipo BEGIN
  SELECT RAISE(ABORT, 'El tipo de categoria es inmutable');
END;
CREATE TRIGGER categoria_codigo_inmutable BEFORE UPDATE OF codigo_sistema ON categorias WHEN NEW.codigo_sistema IS NOT OLD.codigo_sistema BEGIN
  SELECT RAISE(ABORT, 'El codigo de sistema es inmutable');
END;
CREATE TRIGGER sueldo_no_archivar BEFORE UPDATE OF activo ON categorias WHEN OLD.codigo_sistema = 'SUELDO' AND NEW.activo = 0 BEGIN
  SELECT RAISE(ABORT, 'La categoria sueldo no se archiva');
END;
CREATE TRIGGER sueldo_no_borrar BEFORE DELETE ON categorias WHEN OLD.codigo_sistema = 'SUELDO' BEGIN
  SELECT RAISE(ABORT, 'La categoria sueldo no se elimina');
END;
CREATE TRIGGER movimiento_categoria_activa_insert BEFORE INSERT ON movimientos
WHEN NOT EXISTS(SELECT 1 FROM categorias WHERE id = NEW.categoria_id AND activo = 1)
BEGIN SELECT RAISE(ABORT, 'La categoria no esta activa'); END;
CREATE TRIGGER movimiento_categoria_activa_update BEFORE UPDATE OF categoria_id ON movimientos
WHEN NEW.categoria_id != OLD.categoria_id AND NOT EXISTS(SELECT 1 FROM categorias WHERE id = NEW.categoria_id AND activo = 1)
BEGIN SELECT RAISE(ABORT, 'La categoria no esta activa'); END;
CREATE TRIGGER detalle_sueldo_movimiento_categoria BEFORE UPDATE OF categoria_id ON movimientos
WHEN EXISTS(SELECT 1 FROM detalles_sueldo WHERE movimiento_id = OLD.id)
AND NOT EXISTS(SELECT 1 FROM categorias WHERE id = NEW.categoria_id AND codigo_sistema = 'SUELDO')
BEGIN SELECT RAISE(ABORT, 'El detalle salarial requiere categoria sueldo'); END;
CREATE TRIGGER detalle_sueldo_categoria_insert BEFORE INSERT ON detalles_sueldo
WHEN NOT EXISTS(SELECT 1 FROM movimientos m JOIN categorias c ON c.id = m.categoria_id WHERE m.id = NEW.movimiento_id AND c.codigo_sistema = 'SUELDO')
BEGIN SELECT RAISE(ABORT, 'El detalle requiere categoria sueldo'); END;
CREATE TRIGGER detalle_sueldo_categoria_update BEFORE UPDATE OF movimiento_id ON detalles_sueldo
WHEN NOT EXISTS(SELECT 1 FROM movimientos m JOIN categorias c ON c.id = m.categoria_id WHERE m.id = NEW.movimiento_id AND c.codigo_sistema = 'SUELDO')
BEGIN SELECT RAISE(ABORT, 'El detalle requiere categoria sueldo'); END;
CREATE TRIGGER presupuesto_gasto_categoria_insert BEFORE INSERT ON presupuestos_gasto
WHEN NOT EXISTS(SELECT 1 FROM categorias WHERE id = NEW.categoria_id AND tipo = 'gasto')
BEGIN SELECT RAISE(ABORT, 'El presupuesto requiere categoria gasto'); END;
CREATE TRIGGER presupuesto_gasto_categoria_update BEFORE UPDATE OF categoria_id ON presupuestos_gasto
WHEN NOT EXISTS(SELECT 1 FROM categorias WHERE id = NEW.categoria_id AND tipo = 'gasto')
BEGIN SELECT RAISE(ABORT, 'El presupuesto requiere categoria gasto'); END;
`;
