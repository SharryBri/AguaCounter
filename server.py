from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
import json
import os
import sqlite3
from datetime import datetime


BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "agua_kt.db"
PORT = int(os.environ.get("PORT", "8080"))


def get_database():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    with get_database() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS sales (
                id TEXT PRIMARY KEY,
                date TEXT NOT NULL,
                payment TEXT NOT NULL,
                customer TEXT NOT NULL DEFAULT '',
                reference TEXT NOT NULL DEFAULT '',
                mobile_name TEXT NOT NULL DEFAULT '',
                delivery INTEGER NOT NULL DEFAULT 0,
                total_bs REAL NOT NULL DEFAULT 0,
                bottle_usd REAL NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS sale_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sale_id TEXT NOT NULL,
                product_id TEXT NOT NULL,
                name TEXT NOT NULL,
                quantity REAL NOT NULL,
                unit_price REAL NOT NULL,
                FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS expenses (
                id TEXT PRIMARY KEY,
                date TEXT NOT NULL,
                amount REAL NOT NULL,
                note TEXT NOT NULL,
                currency TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS prices (
                key TEXT PRIMARY KEY,
                regular REAL,
                delivery REAL,
                value REAL
            );

            CREATE TABLE IF NOT EXISTS app_metadata (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )
        connection.execute(
            "INSERT OR IGNORE INTO app_metadata (key, value) VALUES (?, ?)",
            ("initialized_at", datetime.now().isoformat()),
        )

        sales_count = connection.execute("SELECT COUNT(*) FROM sales").fetchone()[0]
        expenses_count = connection.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
        prices_count = connection.execute("SELECT COUNT(*) FROM prices").fetchone()[0]

    if sales_count == 0 and expenses_count == 0 and prices_count == 0:
        seed_path = BASE_DIR / "data.json"
        if seed_path.is_file():
            try:
                seed = json.loads(seed_path.read_text(encoding="utf-8"))
                replace_state(seed)
                print("Datos iniciales cargados desde data.json")
            except (json.JSONDecodeError, ValueError, OSError) as error:
                print("No se pudo cargar data.json: %s" % error)


def read_state():
    with get_database() as connection:
        sales = []
        sale_rows = connection.execute(
            "SELECT * FROM sales ORDER BY date DESC"
        ).fetchall()

        for sale_row in sale_rows:
            sale_id = sale_row["id"]
            item_rows = connection.execute(
                "SELECT product_id AS id, name, quantity AS qty, unit_price AS unitPrice "
                "FROM sale_items WHERE sale_id = ?",
                (sale_id,),
            ).fetchall()

            extra_rows = connection.execute(
                "SELECT * FROM app_metadata WHERE key LIKE 'extra:%:" + sale_id + "'"
            ).fetchall()
            extras = {
                row["key"].split(":")[1]: row["value"]
                for row in extra_rows
            }

            sales.append(
                {
                    "id": sale_id,
                    "date": sale_row["date"],
                    "payment": sale_row["payment"],
                    "customer": sale_row["customer"],
                    "reference": sale_row["reference"],
                    "mobileName": sale_row["mobile_name"],
                    "delivery": bool(sale_row["delivery"]),
                    "totalBs": sale_row["total_bs"],
                    "bottleUsd": sale_row["bottle_usd"],
                    "items": [dict(item) for item in item_rows],
                    "bottleQty": int(extras.get("bottleQty", 0)),
                    "bottle12Qty": int(extras.get("bottle12Qty", 0)),
                    "maintenanceQty": int(extras.get("maintenanceQty", 0)),
                    "lidQty": int(extras.get("lidQty", 0)),
                }
            )

        expenses = [
            {
                "id": row["id"],
                "date": row["date"],
                "amount": row["amount"],
                "note": row["note"],
                "currency": row["currency"],
            }
            for row in connection.execute(
                "SELECT * FROM expenses ORDER BY date DESC"
            ).fetchall()
        ]

        prices = {}
        for row in connection.execute("SELECT * FROM prices").fetchall():
            if row["regular"] is not None or row["delivery"] is not None:
                prices[row["key"]] = {
                    "regular": row["regular"],
                    "delivery": row["delivery"],
                }
            elif row["value"] is not None:
                prices[row["key"]] = row["value"]

    return {"sales": sales, "expenses": expenses, "prices": prices}


def replace_state(state):
    if not isinstance(state, dict):
        raise ValueError("El estado debe ser un objeto JSON.")

    sales = state.get("sales")
    expenses = state.get("expenses")
    prices = state.get("prices")
    if not isinstance(sales, list) or not isinstance(expenses, list) or not isinstance(prices, dict):
        raise ValueError("El estado no contiene compras, gastos y precios validos.")

    with get_database() as connection:
        connection.execute("BEGIN")
        connection.execute("DELETE FROM app_metadata WHERE key LIKE 'extra:%'")
        connection.execute("DELETE FROM sale_items")
        connection.execute("DELETE FROM sales")
        connection.execute("DELETE FROM expenses")
        connection.execute("DELETE FROM prices")

        for sale in sales:
            if not isinstance(sale, dict) or not isinstance(sale.get("id"), str):
                raise ValueError("Existe una compra con datos invalidos.")

            connection.execute(
                """
                INSERT INTO sales (
                    id, date, payment, customer, reference, mobile_name,
                    delivery, total_bs, bottle_usd
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    sale["id"],
                    sale.get("date", ""),
                    sale.get("payment", "cash"),
                    sale.get("customer", ""),
                    sale.get("reference", ""),
                    sale.get("mobileName", ""),
                    int(bool(sale.get("delivery"))),
                    float(sale.get("totalBs") or sale.get("total") or 0),
                    float(sale.get("bottleUsd") or 0),
                ),
            )

            for item in sale.get("items") or []:
                if not isinstance(item, dict):
                    continue
                connection.execute(
                    """
                    INSERT INTO sale_items (
                        sale_id, product_id, name, quantity, unit_price
                    ) VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        sale["id"],
                        item.get("id", ""),
                        item.get("name", ""),
                        float(item.get("qty") or 0),
                        float(item.get("unitPrice") or 0),
                    ),
                )

            for extra_key in ("bottleQty", "bottle12Qty", "maintenanceQty", "lidQty"):
                connection.execute(
                    "INSERT INTO app_metadata (key, value) VALUES (?, ?)",
                    ("extra:" + extra_key + ":" + sale["id"], str(sale.get(extra_key) or 0)),
                )

        for expense in expenses:
            if not isinstance(expense, dict) or not isinstance(expense.get("id"), str):
                raise ValueError("Existe un gasto con datos invalidos.")
            connection.execute(
                """
                INSERT INTO expenses (id, date, amount, note, currency)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    expense["id"],
                    expense.get("date", ""),
                    float(expense.get("amount") or 0),
                    expense.get("note", ""),
                    expense.get("currency", "BS"),
                ),
            )

        for key, value in prices.items():
            if isinstance(value, dict):
                connection.execute(
                    "INSERT INTO prices (key, regular, delivery) VALUES (?, ?, ?)",
                    (key, float(value.get("regular") or 0), float(value.get("delivery") or 0)),
                )
            else:
                connection.execute(
                    "INSERT INTO prices (key, value) VALUES (?, ?)",
                    (key, float(value or 0)),
                )


class AguaKTHandler(BaseHTTPRequestHandler):
    server_version = "AguaKTServer/1.0"

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path

        if path == "/api/state":
            self.send_json(200, read_state())
            return

        if path == "/" or path == "":
            path = "/aguacounter.html"

        file_path = (BASE_DIR / path.lstrip("/")).resolve()
        if BASE_DIR not in file_path.parents and file_path != BASE_DIR:
            self.send_error(403)
            return
        if not file_path.is_file():
            self.send_error(404)
            return

        content_types = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".json": "application/json; charset=utf-8",
        }
        content = file_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_types.get(file_path.suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_PUT(self):
        path = urlparse(self.path).path
        if path != "/api/state":
            self.send_json(404, {"error": "Ruta no encontrada."})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            state = json.loads(self.rfile.read(length).decode("utf-8"))
            replace_state(state)
            self.send_json(200, {"ok": True, "database": DATABASE_PATH.name})
        except (json.JSONDecodeError, ValueError, sqlite3.Error) as error:
            self.send_json(400, {"error": str(error)})

    def log_message(self, format_string, *args):
        print("%s - %s" % (self.address_string(), format_string % args))


if __name__ == "__main__":
    initialize_database()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), AguaKTHandler)
    print("Agua KT disponible en http://localhost:%d" % PORT)
    print("Base de datos SQLite: %s" % DATABASE_PATH)
    server.serve_forever()
