"""Ecommerce Admin Dashboard API.

Production basics included: JWT authentication (seeded admin user), salted
PBKDF2 password hashing, Pydantic validation, foreign-key integrity,
pagination/search/sort on list endpoints and CSV export for orders.
"""
import csv
import hashlib
import hmac
import io
import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import List, Literal, Optional

import jwt
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, field_validator

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


def _load_dotenv():
    """Load KEY=VALUE pairs from ../.env or ./.env (real env vars win)."""
    for path in (os.path.join(BASE_DIR, "..", ".env"), os.path.join(BASE_DIR, ".env")):
        if os.path.isfile(path):
            with open(path, encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        key, _, value = line.partition("=")
                        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()

DB = os.environ.get("APP_DB_PATH") or os.path.join(BASE_DIR, "app.db")
JWT_SECRET = os.environ.get("JWT_SECRET", "dev-only-change-me-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.environ.get("JWT_EXPIRE_MINUTES", "480"))
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

app = FastAPI(title="Ecommerce Admin Dashboard API")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    parts = []
    for err in exc.errors():
        field = ".".join(str(p) for p in err["loc"] if p not in ("body", "query"))
        parts.append(f"{field}: {err['msg']}" if field else err["msg"])
    return JSONResponse(status_code=400, content={"detail": "; ".join(parts)})


@app.exception_handler(sqlite3.IntegrityError)
async def integrity_handler(request: Request, exc: sqlite3.IntegrityError):
    return JSONResponse(
        status_code=409, content={"detail": "Record conflicts with existing data."}
    )


# --------------------------------------------------------------------------- #
# Database
# --------------------------------------------------------------------------- #
def db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), bytes.fromhex(salt), 200_000
    ).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, digest = stored.split("$", 1)
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), bytes.fromhex(salt), 200_000
    ).hex()
    return hmac.compare_digest(candidate, digest)


def init():
    conn = db()
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'admin',
            created_at TEXT DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS products(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL, sku TEXT NOT NULL UNIQUE, category TEXT NOT NULL,
            price REAL NOT NULL CHECK(price >= 0),
            stock INTEGER NOT NULL CHECK(stock >= 0),
            status TEXT NOT NULL DEFAULT 'Active');
        CREATE TABLE IF NOT EXISTS customers(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
            phone TEXT NOT NULL, city TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS orders(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_id INTEGER NOT NULL REFERENCES customers(id),
            total REAL NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'Pending',
            created_at TEXT DEFAULT (date('now')));
        CREATE TABLE IF NOT EXISTS order_items(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
            product_id INTEGER NOT NULL REFERENCES products(id),
            qty INTEGER NOT NULL CHECK(qty > 0), price REAL NOT NULL);
        """
    )
    # Unique indexes also protect databases created by older versions.
    for stmt in (
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku ON products(sku)",
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_email ON customers(email)",
    ):
        try:
            cur.execute(stmt)
        except sqlite3.IntegrityError:
            pass  # legacy duplicates: application-level checks still apply

    if not cur.execute("SELECT id FROM users WHERE username='admin'").fetchone():
        cur.execute(
            "INSERT INTO users(username,password_hash,role) VALUES(?,?,?)",
            ("admin", hash_password("admin123"), "admin"),
        )

    if cur.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
        products = [
            ("Wireless Earbuds Pro", "EL-1001", "Electronics", 6499, 120),
            ("Cotton Kurta - White", "CL-2001", "Clothing", 3499, 85),
            ("Leather Wallet", "AC-3001", "Accessories", 2199, 60),
            ("Smart Watch Series 5", "EL-1002", "Electronics", 12999, 45),
            ("Running Shoes", "SH-4001", "Shoes", 7999, 70),
            ("Ceramic Dinner Set (16 pc)", "HM-5001", "Home", 9499, 30),
            ("Bluetooth Speaker", "EL-1003", "Electronics", 4599, 95),
            ("Lawn Suit 3-Piece", "CL-2002", "Clothing", 5999, 110),
            ("Stainless Steel Bottle 1L", "HM-5002", "Home", 1499, 200),
            ("Laptop Backpack", "AC-3002", "Accessories", 4299, 55),
            ("Face Serum 30ml", "BT-6001", "Beauty", 1899, 140),
            ("Cricket Bat - English Willow", "SP-7001", "Sports", 11499, 25),
        ]
        cur.executemany(
            "INSERT INTO products(name,sku,category,price,stock) VALUES(?,?,?,?,?)",
            products,
        )
        customers = [
            ("Ahmed Khan", "ahmed.khan@gmail.com", "0300-1234567", "Lahore"),
            ("Fatima Noor", "fatima.noor@gmail.com", "0321-7654321", "Karachi"),
            ("Bilal Hussain", "bilal.h@gmail.com", "0333-9876543", "Islamabad"),
            ("Ayesha Malik", "ayesha.malik@gmail.com", "0301-5551234", "Faisalabad"),
            ("Usman Tariq", "usman.tariq@gmail.com", "0345-2223344", "Multan"),
            ("Zara Ahmed", "zara.ahmed@gmail.com", "0312-8889900", "Rawalpindi"),
            ("Hassan Raza", "hassan.raza@gmail.com", "0302-1112233", "Peshawar"),
            ("Maryam Aslam", "maryam.aslam@gmail.com", "0322-4445566", "Gujranwala"),
        ]
        cur.executemany(
            "INSERT INTO customers(name,email,phone,city) VALUES(?,?,?,?)", customers
        )
        seed_orders = [
            (1, [(1, 1), (7, 1)], "Delivered", 6),
            (2, [(8, 2)], "Delivered", 5),
            (3, [(4, 1)], "Shipped", 3),
            (4, [(2, 1), (3, 1)], "Delivered", 2),
            (5, [(5, 1)], "Processing", 1),
            (6, [(11, 2), (9, 1)], "Pending", 0),
            (7, [(12, 1)], "Shipped", 4),
            (8, [(6, 1)], "Pending", 0),
        ]
        for cid, items, status, days_ago in seed_orders:
            total, rows = 0, []
            for pid, qty in items:
                price = cur.execute(
                    "SELECT price FROM products WHERE id=?", (pid,)
                ).fetchone()[0]
                total += price * qty
                rows.append((pid, qty, price))
            cur.execute(
                "INSERT INTO orders(customer_id,total,status,created_at)"
                " VALUES(?,?,?,date('now',?))",
                (cid, total, status, f"-{days_ago} days"),
            )
            oid = cur.lastrowid
            cur.executemany(
                "INSERT INTO order_items(order_id,product_id,qty,price) VALUES(?,?,?,?)",
                [(oid, p, q, pr) for p, q, pr in rows],
            )
    conn.commit()
    conn.close()


init()


# --------------------------------------------------------------------------- #
# Auth
# --------------------------------------------------------------------------- #
def get_current_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            401, "Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        raise HTTPException(
            401, "Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    conn = db()
    user = conn.execute(
        "SELECT id,username,role FROM users WHERE id=?", (payload.get("sub"),)
    ).fetchone()
    conn.close()
    if not user:
        raise HTTPException(401, "Invalid or expired token")
    return dict(user)


def _strip(value):
    return value.strip() if isinstance(value, str) else value


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)

    _clean = field_validator("username", mode="before")(_strip)


class Product(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    sku: str = Field(min_length=1, max_length=60)
    category: str = Field(min_length=1, max_length=80)
    price: float = Field(ge=0)
    stock: int = Field(ge=0)
    status: Literal["Active", "Inactive"] = "Active"

    _clean = field_validator("name", "sku", "category", mode="before")(_strip)


class Customer(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=160)
    phone: str = Field(min_length=5, max_length=30)
    city: str = Field(min_length=1, max_length=80)

    _clean = field_validator("name", "email", "phone", "city", mode="before")(_strip)

    @field_validator("email")
    @classmethod
    def check_email(cls, value):
        value = value.lower()
        if not EMAIL_RE.match(value):
            raise ValueError("must be a valid email address")
        return value


class OrderItem(BaseModel):
    product_id: int = Field(gt=0)
    qty: int = Field(ge=1)


class OrderIn(BaseModel):
    customer_id: int = Field(gt=0)
    items: List[OrderItem] = Field(min_length=1)


class StatusIn(BaseModel):
    status: Literal["Pending", "Processing", "Shipped", "Delivered", "Cancelled"]


# --------------------------------------------------------------------------- #
# Pagination helpers
# --------------------------------------------------------------------------- #
def _like(term: str) -> str:
    return "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def paginate(conn, select_sql, count_sql, args, page, page_size,
             sort_by, sort_dir, allowed_sorts, default_sort):
    if sort_dir not in ("asc", "desc"):
        raise HTTPException(400, "sort_dir must be 'asc' or 'desc'")
    sort_expr = allowed_sorts.get(sort_by or default_sort)
    if sort_expr is None:
        raise HTTPException(
            400, f"sort_by must be one of: {', '.join(sorted(allowed_sorts))}"
        )
    total = conn.execute(count_sql, args).fetchone()[0]
    rows = conn.execute(
        f"{select_sql} ORDER BY {sort_expr} {sort_dir.upper()} LIMIT ? OFFSET ?",
        [*args, page_size, (page - 1) * page_size],
    ).fetchall()
    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


Page = Query(1, ge=1)
PageSize = Query(10, ge=1, le=100)


def _search(search: str, q: str) -> str:
    return (search or q or "").strip()


# --------------------------------------------------------------------------- #
# Public routes
# --------------------------------------------------------------------------- #
@app.get("/api/health")
def health():
    return {"status": "ok", "service": "ecommerce-admin-dashboard"}


@app.post("/api/auth/login")
def login(body: LoginIn):
    conn = db()
    user = conn.execute(
        "SELECT * FROM users WHERE username=?", (body.username,)
    ).fetchone()
    conn.close()
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid username or password")
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {
            "sub": str(user["id"]),
            "username": user["username"],
            "role": user["role"],
            "iat": now,
            "exp": now + timedelta(minutes=JWT_EXPIRE_MINUTES),
        },
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user["id"], "username": user["username"], "role": user["role"]},
    }


# --------------------------------------------------------------------------- #
# Protected routes
# --------------------------------------------------------------------------- #
api = APIRouter(dependencies=[Depends(get_current_user)])


@api.get("/api/auth/me")
def me(user=Depends(get_current_user)):
    return user


@api.get("/api/dashboard")
def dashboard():
    conn = db()

    def one(query):
        return conn.execute(query).fetchone()[0] or 0

    stats = {
        "total_products": one("SELECT COUNT(*) FROM products"),
        "total_customers": one("SELECT COUNT(*) FROM customers"),
        "total_orders": one("SELECT COUNT(*) FROM orders"),
        "total_revenue": one(
            "SELECT SUM(total) FROM orders WHERE status!='Cancelled'"
        ),
        "pending_orders": one("SELECT COUNT(*) FROM orders WHERE status='Pending'"),
        "low_stock": one("SELECT COUNT(*) FROM products WHERE stock<30"),
    }
    recent = [
        dict(r)
        for r in conn.execute(
            "SELECT o.*,cu.name customer_name FROM orders o"
            " JOIN customers cu ON cu.id=o.customer_id ORDER BY o.id DESC LIMIT 6"
        )
    ]
    by_status = [
        dict(r) for r in conn.execute("SELECT status,COUNT(*) count FROM orders GROUP BY status")
    ]
    by_category = [
        dict(r)
        for r in conn.execute(
            "SELECT category,COUNT(*) count,SUM(stock) stock FROM products"
            " GROUP BY category ORDER BY count DESC"
        )
    ]
    top = [
        dict(r)
        for r in conn.execute(
            "SELECT p.name,SUM(oi.qty) sold FROM order_items oi"
            " JOIN products p ON p.id=oi.product_id GROUP BY p.id"
            " ORDER BY sold DESC LIMIT 5"
        )
    ]
    conn.close()
    return {
        "stats": stats,
        "recent_orders": recent,
        "orders_by_status": by_status,
        "products_by_category": by_category,
        "top_products": top,
    }


# --- Products -------------------------------------------------------------- #
@api.get("/api/products")
def list_products(page: int = Page, page_size: int = PageSize, search: str = "",
                  q: str = "", sort_by: str = "id", sort_dir: str = "desc"):
    term = _search(search, q)
    where, args = "", []
    if term:
        where = " WHERE (name LIKE ? ESCAPE '\\' OR sku LIKE ? ESCAPE '\\'"
        where += " OR category LIKE ? ESCAPE '\\')"
        args = [_like(term)] * 3
    conn = db()
    result = paginate(
        conn, f"SELECT * FROM products{where}", f"SELECT COUNT(*) FROM products{where}",
        args, page, page_size, sort_by, sort_dir,
        {"id": "id", "name": "name", "sku": "sku", "category": "category",
         "price": "price", "stock": "stock", "status": "status"}, "id",
    )
    conn.close()
    return result


def _check_product_unique(conn, product: Product, exclude_id=None):
    rows = conn.execute(
        "SELECT id,sku,name FROM products WHERE lower(sku)=lower(?) OR lower(name)=lower(?)",
        (product.sku, product.name),
    ).fetchall()
    for row in rows:
        if exclude_id is not None and row["id"] == exclude_id:
            continue
        if row["sku"].lower() == product.sku.lower():
            raise HTTPException(409, f"A product with SKU '{product.sku}' already exists")
        raise HTTPException(409, f"A product named '{product.name}' already exists")


@api.post("/api/products", status_code=201)
def create_product(product: Product):
    conn = db()
    _check_product_unique(conn, product)
    cur = conn.execute(
        "INSERT INTO products(name,sku,category,price,stock,status) VALUES(?,?,?,?,?,?)",
        (product.name, product.sku, product.category,
         product.price, product.stock, product.status),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM products WHERE id=?", (cur.lastrowid,)).fetchone())
    conn.close()
    return row


@api.put("/api/products/{pid}")
def update_product(pid: int, product: Product):
    conn = db()
    if not conn.execute("SELECT id FROM products WHERE id=?", (pid,)).fetchone():
        conn.close()
        raise HTTPException(404, "Product not found")
    _check_product_unique(conn, product, exclude_id=pid)
    conn.execute(
        "UPDATE products SET name=?,sku=?,category=?,price=?,stock=?,status=? WHERE id=?",
        (product.name, product.sku, product.category,
         product.price, product.stock, product.status, pid),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM products WHERE id=?", (pid,)).fetchone())
    conn.close()
    return row


@api.delete("/api/products/{pid}")
def delete_product(pid: int):
    conn = db()
    if not conn.execute("SELECT id FROM products WHERE id=?", (pid,)).fetchone():
        conn.close()
        raise HTTPException(404, "Product not found")
    if conn.execute(
        "SELECT id FROM order_items WHERE product_id=? LIMIT 1", (pid,)
    ).fetchone():
        conn.close()
        raise HTTPException(409, "Product is used in existing orders and cannot be deleted")
    conn.execute("DELETE FROM products WHERE id=?", (pid,))
    conn.commit()
    conn.close()
    return {"ok": True}


# --- Customers ------------------------------------------------------------- #
@api.get("/api/customers")
def list_customers(page: int = Page, page_size: int = PageSize, search: str = "",
                   q: str = "", sort_by: str = "id", sort_dir: str = "desc"):
    term = _search(search, q)
    where, args = "", []
    if term:
        cols = ["name", "email", "city", "phone"]
        where = " WHERE (" + " OR ".join(f"{c} LIKE ? ESCAPE '\\'" for c in cols) + ")"
        args = [_like(term)] * len(cols)
    conn = db()
    result = paginate(
        conn, f"SELECT * FROM customers{where}",
        f"SELECT COUNT(*) FROM customers{where}", args, page, page_size,
        sort_by, sort_dir,
        {"id": "id", "name": "name", "email": "email", "city": "city"}, "id",
    )
    conn.close()
    return result


def _check_customer_unique(conn, customer: Customer, exclude_id=None):
    row = conn.execute(
        "SELECT id FROM customers WHERE lower(email)=lower(?)", (customer.email,)
    ).fetchone()
    if row and row["id"] != exclude_id:
        raise HTTPException(409, f"A customer with email '{customer.email}' already exists")


@api.post("/api/customers", status_code=201)
def create_customer(customer: Customer):
    conn = db()
    _check_customer_unique(conn, customer)
    cur = conn.execute(
        "INSERT INTO customers(name,email,phone,city) VALUES(?,?,?,?)",
        (customer.name, customer.email, customer.phone, customer.city),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM customers WHERE id=?", (cur.lastrowid,)).fetchone())
    conn.close()
    return row


@api.put("/api/customers/{cid}")
def update_customer(cid: int, customer: Customer):
    conn = db()
    if not conn.execute("SELECT id FROM customers WHERE id=?", (cid,)).fetchone():
        conn.close()
        raise HTTPException(404, "Customer not found")
    _check_customer_unique(conn, customer, exclude_id=cid)
    conn.execute(
        "UPDATE customers SET name=?,email=?,phone=?,city=? WHERE id=?",
        (customer.name, customer.email, customer.phone, customer.city, cid),
    )
    conn.commit()
    row = dict(conn.execute("SELECT * FROM customers WHERE id=?", (cid,)).fetchone())
    conn.close()
    return row


@api.delete("/api/customers/{cid}")
def delete_customer(cid: int):
    conn = db()
    if not conn.execute("SELECT id FROM customers WHERE id=?", (cid,)).fetchone():
        conn.close()
        raise HTTPException(404, "Customer not found")
    if conn.execute("SELECT id FROM orders WHERE customer_id=? LIMIT 1", (cid,)).fetchone():
        conn.close()
        raise HTTPException(409, "Customer has existing orders and cannot be deleted")
    conn.execute("DELETE FROM customers WHERE id=?", (cid,))
    conn.commit()
    conn.close()
    return {"ok": True}


# --- Orders ---------------------------------------------------------------- #
@api.get("/api/orders")
def list_orders(page: int = Page, page_size: int = PageSize, search: str = "",
                q: str = "", status: str = "", sort_by: str = "id",
                sort_dir: str = "desc"):
    term = _search(search, q)
    clauses, args = [], []
    if status:
        if status not in ("Pending", "Processing", "Shipped", "Delivered", "Cancelled"):
            raise HTTPException(400, "Invalid order status filter")
        clauses.append("o.status=?")
        args.append(status)
    if term:
        clauses.append(
            "(cu.name LIKE ? ESCAPE '\\' OR cu.city LIKE ? ESCAPE '\\'"
            " OR CAST(o.id AS TEXT) LIKE ? ESCAPE '\\' OR o.status LIKE ? ESCAPE '\\')"
        )
        args += [_like(term)] * 4
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    base = (" FROM orders o JOIN customers cu ON cu.id=o.customer_id" + where)
    conn = db()
    result = paginate(
        conn,
        "SELECT o.*,cu.name customer_name,cu.city" + base,
        "SELECT COUNT(*)" + base,
        args, page, page_size, sort_by, sort_dir,
        {"id": "o.id", "created_at": "o.created_at", "total": "o.total",
         "status": "o.status", "customer_name": "cu.name"}, "id",
    )
    for order in result["items"]:
        order["items"] = [
            dict(x)
            for x in conn.execute(
                "SELECT oi.*,p.name product_name FROM order_items oi"
                " JOIN products p ON p.id=oi.product_id WHERE oi.order_id=?",
                (order["id"],),
            )
        ]
    conn.close()
    return result


@api.get("/api/orders/export.csv")
def export_orders_csv(search: str = "", status: str = ""):
    clauses, args = [], []
    if status:
        clauses.append("o.status=?")
        args.append(status)
    if search.strip():
        clauses.append("(cu.name LIKE ? ESCAPE '\\' OR cu.city LIKE ? ESCAPE '\\')")
        args += [_like(search.strip())] * 2
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    conn = db()
    rows = conn.execute(
        "SELECT o.id,cu.name customer_name,cu.email,cu.city,o.created_at,o.status,o.total,"
        " (SELECT group_concat(p.name || ' x' || oi.qty, '; ') FROM order_items oi"
        "  JOIN products p ON p.id=oi.product_id WHERE oi.order_id=o.id) items"
        " FROM orders o JOIN customers cu ON cu.id=o.customer_id"
        + where + " ORDER BY o.id DESC",
        args,
    ).fetchall()
    conn.close()
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["order_id", "customer", "email", "city", "date", "status", "total_pkr", "items"])
    for r in rows:
        writer.writerow([r["id"], r["customer_name"], r["email"], r["city"],
                         r["created_at"], r["status"], r["total"], r["items"] or ""])
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="orders.csv"'},
    )


@api.post("/api/orders", status_code=201)
def create_order(order: OrderIn):
    conn = db()
    try:
        if not conn.execute(
            "SELECT id FROM customers WHERE id=?", (order.customer_id,)
        ).fetchone():
            raise HTTPException(404, "Customer not found")
        # Merge duplicate product lines so stock is checked on the total qty.
        merged = {}
        for item in order.items:
            merged[item.product_id] = merged.get(item.product_id, 0) + item.qty
        total, lines = 0.0, []
        for product_id, qty in merged.items():
            product = conn.execute(
                "SELECT * FROM products WHERE id=?", (product_id,)
            ).fetchone()
            if not product:
                raise HTTPException(404, f"Product {product_id} not found")
            if product["status"] != "Active":
                raise HTTPException(400, f"Product '{product['name']}' is inactive")
            if product["stock"] < qty:
                raise HTTPException(
                    400,
                    f"Insufficient stock for {product['name']} "
                    f"(available {product['stock']})",
                )
            total += product["price"] * qty
            lines.append((product_id, qty, product["price"]))
        cur = conn.execute(
            "INSERT INTO orders(customer_id,total,status) VALUES(?,?,'Pending')",
            (order.customer_id, total),
        )
        oid = cur.lastrowid
        for product_id, qty, price in lines:
            conn.execute(
                "INSERT INTO order_items(order_id,product_id,qty,price) VALUES(?,?,?,?)",
                (oid, product_id, qty, price),
            )
            conn.execute(
                "UPDATE products SET stock=stock-? WHERE id=?", (qty, product_id)
            )
        conn.commit()
        row = dict(conn.execute("SELECT * FROM orders WHERE id=?", (oid,)).fetchone())
        return row
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


@api.patch("/api/orders/{oid}/status")
def order_status(oid: int, body: StatusIn):
    conn = db()
    try:
        order = conn.execute("SELECT status FROM orders WHERE id=?", (oid,)).fetchone()
        if not order:
            raise HTTPException(404, "Order not found")
        old_status = order["status"]
        items = conn.execute(
            "SELECT product_id,qty FROM order_items WHERE order_id=?", (oid,)
        ).fetchall()
        if body.status == "Cancelled" and old_status != "Cancelled":
            for item in items:  # restore stock
                conn.execute(
                    "UPDATE products SET stock=stock+? WHERE id=?",
                    (item["qty"], item["product_id"]),
                )
        elif old_status == "Cancelled" and body.status != "Cancelled":
            for item in items:  # re-activate: stock must be available again
                product = conn.execute(
                    "SELECT name,stock FROM products WHERE id=?", (item["product_id"],)
                ).fetchone()
                if not product or product["stock"] < item["qty"]:
                    raise HTTPException(
                        400,
                        f"Insufficient stock to re-activate order "
                        f"({product['name'] if product else 'product'} unavailable)",
                    )
            for item in items:
                conn.execute(
                    "UPDATE products SET stock=stock-? WHERE id=?",
                    (item["qty"], item["product_id"]),
                )
        conn.execute("UPDATE orders SET status=? WHERE id=?", (body.status, oid))
        conn.commit()
        return {"ok": True, "status": body.status}
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


@api.delete("/api/orders/{oid}")
def delete_order(oid: int):
    conn = db()
    try:
        order = conn.execute("SELECT status FROM orders WHERE id=?", (oid,)).fetchone()
        if not order:
            raise HTTPException(404, "Order not found")
        if order["status"] != "Cancelled":  # return stock to inventory
            for item in conn.execute(
                "SELECT product_id,qty FROM order_items WHERE order_id=?", (oid,)
            ):
                conn.execute(
                    "UPDATE products SET stock=stock+? WHERE id=?",
                    (item["qty"], item["product_id"]),
                )
        conn.execute("DELETE FROM order_items WHERE order_id=?", (oid,))
        conn.execute("DELETE FROM orders WHERE id=?", (oid,))
        conn.commit()
        return {"ok": True}
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


app.include_router(api)


# --- Hosted demo: serve the built frontend from this same service -----------
# When frontend/dist exists (production build), FastAPI serves it so the whole
# app runs as ONE service (e.g. Render) with no CORS/proxy setup: the frontend
# already calls relative /api/... paths. Locally (no dist) nothing changes and
# the Vite dev server + proxy are used as before. See render.yaml.
_FRONTEND_DIST = os.path.join(os.path.dirname(BASE_DIR), "frontend", "dist")
if os.path.isdir(_FRONTEND_DIST):
    from fastapi.responses import FileResponse
    from fastapi.staticfiles import StaticFiles

    _assets_dir = os.path.join(_FRONTEND_DIST, "assets")
    if os.path.isdir(_assets_dir):
        app.mount("/assets", StaticFiles(directory=_assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def _spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = os.path.normpath(os.path.join(_FRONTEND_DIST, full_path))
        if full_path and candidate.startswith(_FRONTEND_DIST) and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_FRONTEND_DIST, "index.html"))

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
