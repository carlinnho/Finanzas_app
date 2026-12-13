import type { SQLiteDatabase } from 'expo-sqlite';

import { databaseTask, databaseTransaction } from '../database/connection';
import type { Category, MovementType } from '../types/finance';
import { newId } from '../utils/uuid';

const SELECT = `SELECT id, nombre AS name, tipo AS type, icono AS icon, color,
  codigo_sistema AS systemCode, activo AS active, creado_en AS createdAt,
  actualizado_en AS updatedAt FROM categorias`;

function comparableName(name: string): string {
  return name.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLocaleLowerCase('es-PE');
}

async function assertUniqueName(db: SQLiteDatabase, name: string, type: MovementType, exceptId?: string) {
  const rows = await db.getAllAsync<{ id: string; nombre: string }>(
    'SELECT id, nombre FROM categorias WHERE tipo = ?', [type],
  );
  if (rows.some((row) => row.id !== exceptId && comparableName(row.nombre) === comparableName(name))) {
    throw new Error('Ya existe una categoría con ese nombre para este tipo.');
  }
}

export function listCategories(type?: MovementType, activeOnly = false): Promise<Category[]> {
  return databaseTask((db) => db.getAllAsync<Category>(
    `${SELECT} WHERE (? IS NULL OR tipo = ?) AND (? = 0 OR activo = 1) ORDER BY tipo, nombre COLLATE NOCASE`,
    [type ?? null, type ?? null, activeOnly ? 1 : 0],
  ));
}

export function getCategory(id: string): Promise<Category | null> {
  return databaseTask((db) => db.getFirstAsync<Category>(`${SELECT} WHERE id = ?`, [id]));
}

export function insertCategory(input: { name: string; type: MovementType; icon: string; color: string }): Promise<string> {
  return databaseTransaction(async (db) => {
    await assertUniqueName(db, input.name, input.type);
    const id = newId();
    const now = new Date().toISOString();
    await db.runAsync(
      'INSERT INTO categorias(id,nombre,tipo,icono,color,codigo_sistema,activo,creado_en,actualizado_en) VALUES(?,?,?,?,?,NULL,1,?,?)',
      [id, input.name, input.type, input.icon, input.color, now, now],
    );
    return id;
  });
}

export function editCategory(id: string, input: { name: string; icon: string; color: string }): Promise<void> {
  return databaseTransaction(async (db) => {
    const existing = await db.getFirstAsync<Category>(`${SELECT} WHERE id = ?`, [id]);
    if (!existing) throw new Error('La categoría ya no existe.');
    await assertUniqueName(db, input.name, existing.type, id);
    await db.runAsync(
      'UPDATE categorias SET nombre = ?, icono = ?, color = ?, actualizado_en = ? WHERE id = ?',
      [input.name, input.icon, input.color, new Date().toISOString(), id],
    );
  });
}

export function setCategoryActive(id: string, active: boolean): Promise<void> {
  return databaseTransaction(async (db) => {
    const existing = await db.getFirstAsync<Category>(`${SELECT} WHERE id = ?`, [id]);
    if (!existing) throw new Error('La categoría ya no existe.');
    if (existing.systemCode === 'SUELDO' && !active) {
      throw new Error('La categoría de sueldo no se puede archivar.');
    }
    await db.runAsync('UPDATE categorias SET activo = ?, actualizado_en = ? WHERE id = ?',
      [active ? 1 : 0, new Date().toISOString(), id]);
  });
}
