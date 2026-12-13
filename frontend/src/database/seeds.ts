import type { SQLiteDatabase } from 'expo-sqlite';

type SeedCategory = { id: string; name: string; type: 'ingreso' | 'gasto'; icon: string; color: string; systemCode?: 'SUELDO' };

// Stable UUID v4 identifiers keep the initial catalogue consistent across installs.
export const initialCategories: SeedCategory[] = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Sueldo', type: 'ingreso', icon: 'cash', color: '#16A34A', systemCode: 'SUELDO' },
  { id: '00000000-0000-4000-8000-000000000002', name: 'Ingreso externo', type: 'ingreso', icon: 'briefcase', color: '#16A34A' },
  { id: '00000000-0000-4000-8000-000000000003', name: 'Bonificaciones', type: 'ingreso', icon: 'trending-up', color: '#16A34A' },
  { id: '00000000-0000-4000-8000-000000000004', name: 'Gratificaciones', type: 'ingreso', icon: 'gift', color: '#16A34A' },
  { id: '00000000-0000-4000-8000-000000000005', name: 'Ingresos extraordinarios', type: 'ingreso', icon: 'cash-plus', color: '#16A34A' },
  { id: '00000000-0000-4000-8000-000000000006', name: 'Otros ingresos', type: 'ingreso', icon: 'bank', color: '#16A34A' },
  { id: '00000000-0000-4000-8000-000000000007', name: 'Alimentación', type: 'gasto', icon: 'silverware-fork-knife', color: '#0F766E' },
  { id: '00000000-0000-4000-8000-000000000008', name: 'Transporte', type: 'gasto', icon: 'bus', color: '#14B8A6' },
  { id: '00000000-0000-4000-8000-000000000009', name: 'Servicios', type: 'gasto', icon: 'lightning-bolt', color: '#F59E0B' },
  { id: '00000000-0000-4000-8000-000000000010', name: 'Entretenimiento', type: 'gasto', icon: 'movie-open', color: '#6366F1' },
  { id: '00000000-0000-4000-8000-000000000011', name: 'Compras personales', type: 'gasto', icon: 'shopping', color: '#DC2626' },
  { id: '00000000-0000-4000-8000-000000000012', name: 'Salud', type: 'gasto', icon: 'medical-bag', color: '#DC2626' },
  { id: '00000000-0000-4000-8000-000000000013', name: 'Aporte al hogar', type: 'gasto', icon: 'home-city', color: '#0F766E' },
  { id: '00000000-0000-4000-8000-000000000014', name: 'Otros gastos', type: 'gasto', icon: 'dots-horizontal-circle', color: '#64748B' },
];

export async function seedInitialData(db: SQLiteDatabase) {
  await db.runAsync('INSERT OR IGNORE INTO monedas(codigo,nombre,simbolo) VALUES(?,?,?)', ['PEN', 'Sol peruano', 'S/']);
  await db.runAsync('INSERT OR IGNORE INTO monedas(codigo,nombre,simbolo) VALUES(?,?,?)', ['USD', 'Dólar estadounidense', '$']);
  await db.runAsync('INSERT OR IGNORE INTO monedas(codigo,nombre,simbolo) VALUES(?,?,?)', ['EUR', 'Euro', '€']);
  await db.runAsync('INSERT OR IGNORE INTO configuracion(id,moneda_codigo,respaldo_automatico) VALUES(1,?,0)', ['PEN']);
  const now = new Date().toISOString();
  for (const category of initialCategories) {
    await db.runAsync(
      'INSERT OR IGNORE INTO categorias(id,nombre,tipo,icono,color,codigo_sistema,activo,creado_en,actualizado_en) VALUES(?,?,?,?,?,?,1,?,?)',
      [category.id, category.name, category.type, category.icon, category.color, category.systemCode ?? null, now, now],
    );
  }
}
