"""API tests. Uses a temporary SQLite database (never the real app.db).

Run from the backend folder:
    pip install -r requirements-dev.txt
    python -m pytest tests -q
"""
import os
import sys
import tempfile
import uuid

# Point the app at a temp DB *before* importing it.
_tmp = tempfile.mkdtemp(prefix="ecommerce-test-")
os.environ["APP_DB_PATH"] = os.path.join(_tmp, "test.db")
os.environ["JWT_SECRET"] = "test-secret"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from fastapi.testclient import TestClient

import main

client = TestClient(main.app)


@pytest.fixture(scope="module")
def headers():
    res = client.post(
        "/api/auth/login", json={"username": "admin", "password": "admin123"}
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def unique(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def test_health_is_public():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_login_ok_and_me(headers):
    res = client.get("/api/auth/me", headers=headers)
    assert res.status_code == 200
    assert res.json()["username"] == "admin"


def test_login_wrong_password():
    res = client.post(
        "/api/auth/login", json={"username": "admin", "password": "wrong"}
    )
    assert res.status_code == 401


def test_protected_routes_require_token(headers):
    assert client.get("/api/products").status_code == 401
    assert client.get("/api/orders").status_code == 401
    assert client.get("/api/orders/export.csv").status_code == 401
    assert client.get(
        "/api/products", headers={"Authorization": "Bearer not-a-token"}
    ).status_code == 401
    assert client.get("/api/products", headers=headers).status_code == 200


def test_order_stock_decrement_and_cancel_restore(headers):
    sku = unique("SKU")
    product = client.post(
        "/api/products",
        headers=headers,
        json={"name": unique("Widget"), "sku": sku, "category": "Electronics",
              "price": 1000, "stock": 10, "status": "Active"},
    )
    assert product.status_code == 201
    pid = product.json()["id"]

    customer = client.post(
        "/api/customers",
        headers=headers,
        json={"name": "Test Buyer", "email": f"{unique('buyer')}@example.com",
              "phone": "0300-0000000", "city": "Multan"},
    )
    assert customer.status_code == 201

    order = client.post(
        "/api/orders",
        headers=headers,
        json={"customer_id": customer.json()["id"],
              "items": [{"product_id": pid, "qty": 3}]},
    )
    assert order.status_code == 201
    assert order.json()["total"] == 3000

    listed = client.get(f"/api/products?search={sku}", headers=headers).json()
    assert listed["items"][0]["stock"] == 7  # decremented

    cancelled = client.patch(
        f"/api/orders/{order.json()['id']}/status",
        headers=headers,
        json={"status": "Cancelled"},
    )
    assert cancelled.status_code == 200
    listed = client.get(f"/api/products?search={sku}", headers=headers).json()
    assert listed["items"][0]["stock"] == 10  # restored


def test_validation_errors(headers):
    bad_price = client.post(
        "/api/products",
        headers=headers,
        json={"name": unique("Bad"), "sku": unique("BAD"), "category": "Home",
              "price": -5, "stock": 1},
    )
    assert bad_price.status_code == 400

    bad_email = client.post(
        "/api/customers",
        headers=headers,
        json={"name": "No Email", "email": "not-an-email",
              "phone": "0300-0000000", "city": "Lahore"},
    )
    assert bad_email.status_code == 400

    missing_customer = client.post(
        "/api/orders",
        headers=headers,
        json={"customer_id": 999999, "items": [{"product_id": 1, "qty": 1}]},
    )
    assert missing_customer.status_code == 404

    empty_order = client.post(
        "/api/orders", headers=headers, json={"customer_id": 1, "items": []}
    )
    assert empty_order.status_code == 400


def test_duplicate_sku_conflict(headers):
    sku = unique("DUP")
    body = {"name": unique("First"), "sku": sku, "category": "Home",
            "price": 100, "stock": 5}
    assert client.post("/api/products", headers=headers, json=body).status_code == 201
    body["name"] = unique("Second")
    assert client.post("/api/products", headers=headers, json=body).status_code == 409


def test_pagination_search_and_sort(headers):
    res = client.get(
        "/api/orders?page=1&page_size=2&sort_by=total&sort_dir=desc", headers=headers
    )
    assert res.status_code == 200
    data = res.json()
    assert data["page"] == 1 and data["page_size"] == 2
    assert len(data["items"]) <= 2
    assert data["total"] >= len(data["items"])
    totals = [o["total"] for o in data["items"]]
    assert totals == sorted(totals, reverse=True)

    page2 = client.get("/api/orders?page=2&page_size=2", headers=headers).json()
    assert page2["page"] == 2
    ids1 = {o["id"] for o in data["items"]}
    assert not ids1.intersection(o["id"] for o in page2["items"])

    search = client.get("/api/products?search=Earbuds", headers=headers).json()
    assert search["total"] >= 1
    assert all("earbuds" in p["name"].lower() for p in search["items"])

    assert client.get(
        "/api/orders?sort_by=nope", headers=headers
    ).status_code == 400


def test_csv_export(headers):
    res = client.get("/api/orders/export.csv", headers=headers)
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
    assert "attachment" in res.headers["content-disposition"]
    lines = res.text.strip().splitlines()
    assert lines[0].startswith("order_id,customer,email")
    assert len(lines) >= 2  # header + seeded orders
