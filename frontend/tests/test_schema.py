"""Validate the SQL shipped in schema.ts with Python's SQLite engine."""

import re
import sqlite3
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SCHEMA = re.search(
    r"SCHEMA_V1 = `([\s\S]*?)`;",
    (ROOT / "src/database/schema.ts").read_text(encoding="utf-8"),
).group(1)
SEEDS = re.findall(
    r"\{ id: '([^']+)', name: '([^']+)', type: '([^']+)', icon: '([^']+)', color: '([^']+)'(?:, systemCode: '([^']+)')? \}",
    (ROOT / "src/database/seeds.ts").read_text(encoding="utf-8"),
)


class SchemaTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(SCHEMA)
        self.seed()

    def tearDown(self):
        self.db.close()

    def seed(self):
        self.db.executemany(
            "INSERT OR IGNORE INTO monedas VALUES(?,?,?)",
            [("PEN", "Sol peruano", "S/"), ("USD", "Dólar", "$"), ("EUR", "Euro", "€")],
        )
        self.db.execute("INSERT OR IGNORE INTO configuracion(id, moneda_codigo) VALUES(1,'PEN')")
        self.db.executemany(
            """INSERT OR IGNORE INTO categorias
            (id,nombre,tipo,icono,color,codigo_sistema,activo,creado_en,actualizado_en)
            VALUES(?,?,?,?,?,?,1,?,?)""",
            [(id_, name, kind, icon, color, system or None, "2026-12-08T00:00:00Z", "2026-12-08T00:00:00Z")
             for id_, name, kind, icon, color, system in SEEDS],
        )
        self.db.commit()

    def movement(self, id_="m1", category="00000000-0000-4000-8000-000000000007", amount=250):
        self.db.execute(
            "INSERT INTO movimientos VALUES(?,?,?,?,?,?,?)",
            (id_, category, amount, None, "2026-12-08", "2026-12-08T00:00:00Z", "2026-12-08T00:00:00Z"),
        )

    def test_schema_and_seed_reopen(self):
        tables = self.db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        self.assertEqual(len(tables), 14)
        self.assertEqual(self.db.execute("PRAGMA foreign_keys").fetchone()[0], 1)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(len(SEEDS), 14)
        self.db.execute("UPDATE configuracion SET moneda_codigo='USD' WHERE id=1")
        self.db.execute("UPDATE categorias SET activo=0 WHERE id=?", (SEEDS[6][0],))
        self.seed()
        self.assertEqual(self.db.execute("SELECT count(*) FROM categorias").fetchone()[0], 14)
        self.assertEqual(self.db.execute("SELECT moneda_codigo FROM configuracion").fetchone()[0], "USD")
        self.assertEqual(self.db.execute("SELECT activo FROM categorias WHERE id=?", (SEEDS[6][0],)).fetchone()[0], 0)

    def test_references_and_cascades(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.movement(category="missing")
        self.movement()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM categorias WHERE id=?", (SEEDS[6][0],))
        self.movement(id_="salary", category=SEEDS[0][0], amount=110000)
        self.db.execute("INSERT INTO detalles_sueldo VALUES('salary',125000,'AFP Integra')")
        self.db.execute("INSERT INTO descuentos_sueldo VALUES('discount','salary','Aporte','fijo',15000)")
        self.db.execute("DELETE FROM movimientos WHERE id='salary'")
        self.assertEqual(self.db.execute("SELECT count(*) FROM descuentos_sueldo").fetchone()[0], 0)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_checks_and_guards(self):
        for amount in (0, -1, 1.5):
            with self.assertRaises(sqlite3.IntegrityError):
                self.movement(id_=str(amount), amount=amount)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE categorias SET activo=0 WHERE codigo_sistema='SUELDO'")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE categorias SET tipo='gasto' WHERE codigo_sistema='SUELDO'")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO categorias VALUES(?,?,?,?,?,?,?,?,?)", ("duplicate", "alimentación", "gasto", "cash", "#0F766E", None, 1, "x", "x"))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM configuracion")

    def test_currency_lock_and_category_rules(self):
        self.db.execute("UPDATE configuracion SET moneda_codigo='EUR' WHERE id=1")
        self.movement()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE configuracion SET moneda_codigo='PEN' WHERE id=1")
        self.db.execute("UPDATE categorias SET activo=0 WHERE id=?", (SEEDS[6][0],))
        with self.assertRaises(sqlite3.IntegrityError):
            self.movement(id_="new")
        self.db.execute("UPDATE movimientos SET monto_centavos=300 WHERE id='m1'")
        self.assertEqual(self.db.execute("SELECT monto_centavos FROM movimientos WHERE id='m1'").fetchone()[0], 300)

    def test_persistent_file_and_movement_lifecycle(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "finanzas.db"
            db = sqlite3.connect(path)
            db.execute("PRAGMA foreign_keys = ON")
            db.executescript(SCHEMA)
            db.executemany("INSERT INTO monedas VALUES(?,?,?)", [
                ("PEN", "Sol peruano", "S/"), ("USD", "Dólar", "$"), ("EUR", "Euro", "€"),
            ])
            db.execute("INSERT INTO configuracion(id, moneda_codigo) VALUES(1,'PEN')")
            db.execute("UPDATE configuracion SET moneda_codigo='EUR' WHERE id=1")
            db.executemany(
                """INSERT INTO categorias
                (id,nombre,tipo,icono,color,codigo_sistema,activo,creado_en,actualizado_en)
                VALUES(?,?,?,?,?,?,1,'created','created')""",
                [(id_, name, kind, icon, color, system or None)
                 for id_, name, kind, icon, color, system in SEEDS],
            )
            income_id, expense_id = SEEDS[0][0], SEEDS[6][0]
            db.executemany(
                "INSERT INTO movimientos VALUES(?,?,?,?,?,?,?)",
                [
                    ("income", income_id, 110000, "Sueldo neto", "2026-12-08", "created", "created"),
                    ("expense", expense_id, 250, "Café", "2026-12-09", "created", "created"),
                ],
            )
            db.execute("PRAGMA user_version = 1")
            db.commit()
            db.close()

            db = sqlite3.connect(path)
            db.execute("PRAGMA foreign_keys = ON")
            self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 1)
            self.assertEqual(db.execute("SELECT moneda_codigo FROM configuracion").fetchone()[0], "EUR")
            self.assertEqual(db.execute("SELECT count(*) FROM categorias").fetchone()[0], 14)
            totals = db.execute(
                """SELECT c.tipo, SUM(m.monto_centavos) FROM movimientos m
                JOIN categorias c ON c.id=m.categoria_id
                WHERE m.fecha >= ? AND m.fecha < ? GROUP BY c.tipo""",
                ("2026-12-01", "2027-01-01"),
            ).fetchall()
            self.assertEqual(dict(totals), {"gasto": 250, "ingreso": 110000})
            rows = db.execute(
                """SELECT m.id FROM movimientos m JOIN categorias c ON c.id=m.categoria_id
                WHERE m.fecha >= ? AND m.fecha < ? AND m.categoria_id=? AND c.tipo=?
                ORDER BY m.fecha DESC, m.creado_en DESC, m.id DESC""",
                ("2026-12-01", "2027-01-01", expense_id, "gasto"),
            ).fetchall()
            self.assertEqual(rows, [("expense",)])
            db.execute("UPDATE movimientos SET monto_centavos=300, actualizado_en='updated' WHERE id='expense'")
            self.assertEqual(db.execute("SELECT monto_centavos, creado_en, actualizado_en FROM movimientos WHERE id='expense'").fetchone(), (300, "created", "updated"))
            db.execute("UPDATE categorias SET activo=0 WHERE id=?", (expense_id,))
            self.assertEqual(db.execute("SELECT count(*) FROM movimientos WHERE categoria_id=?", (expense_id,)).fetchone()[0], 1)
            db.execute("DELETE FROM movimientos WHERE id='expense'")
            self.assertEqual(db.execute("SELECT count(*) FROM movimientos").fetchone()[0], 1)
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
            db.close()


if __name__ == "__main__":
    unittest.main()
