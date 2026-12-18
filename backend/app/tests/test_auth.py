"""Accounts, sign-in sessions, refresh-token rotation, CSRF and roles."""

from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import JWT_ALGORITHM, JWT_ISSUER
from app.models import AuthSession, User
from app.models.enums import RoleName
from app.tests.conftest import API, PASSWORD, replace_cookie


def test_guest_session_issues_csrf_token(client):
    body = client.get(f"{API}/auth/session").json()
    assert body["user"] is None and body["canRefresh"] is False
    assert len(body["csrfToken"]) == 43
    assert client.cookies.get("ms_csrf") == body["csrfToken"]
    # Asking again keeps the same token.
    assert client.get(f"{API}/auth/session").json()["csrfToken"] == body["csrfToken"]


def test_register_signs_in_and_normalises(client, db, register):
    body = register(email="  New.Shopper@Example.COM ", full_name="  Asha   Verma ")
    assert body["user"]["email"] == "new.shopper@example.com"
    assert body["user"]["fullName"] == "Asha Verma"
    assert body["user"]["role"] == "customer"
    user = db.scalar(select(User).where(User.email == "new.shopper@example.com"))
    assert user.password_hash.startswith("$argon2id$") and PASSWORD not in user.password_hash
    session = client.get(f"{API}/auth/session").json()
    assert session["user"]["email"] == "new.shopper@example.com"


def test_register_rejects_duplicates_and_weak_input(client, register, fake_redis):
    register(email="dup@example.com")
    again = client.post(f"{API}/auth/register", json={"email": "DUP@example.com", "password": PASSWORD, "fullName": "X"})
    assert again.status_code == 409 and again.json()["code"] == "email_taken"
    fake_redis.values.clear()  # this test makes many sign-up attempts; the sign-up rate limit has its own test
    for bad in (
        {"email": "a@example.com", "password": "short", "fullName": "X"},
        {"email": "a@example.com", "password": " " * 12, "fullName": "X"},
        {"email": "not-an-email", "password": PASSWORD, "fullName": "X"},
        {"email": "a@example.com", "password": PASSWORD, "fullName": ""},
        {"email": "a@example.com", "password": PASSWORD, "fullName": "X", "role": "admin"},  # unknown fields are refused
    ):
        assert client.post(f"{API}/auth/register", json=bad).status_code == 422, bad


def test_writes_require_matching_csrf_token(client, make_account):
    user = make_account()
    payload = {"email": user.email, "password": PASSWORD}
    no_header = client.post(f"{API}/auth/login", json=payload)
    assert no_header.status_code == 403 and no_header.json()["code"] == "csrf_failed"
    token = client.get(f"{API}/auth/session").json()["csrfToken"]
    wrong = client.post(f"{API}/auth/login", json=payload, headers={"X-CSRF-Token": "x" * 43})
    assert wrong.status_code == 403
    assert client.post(f"{API}/auth/login", json=payload, headers={"X-CSRF-Token": token}).status_code == 200


def test_login_failures_do_not_reveal_which_emails_exist(client, login, make_account):
    user = make_account()
    wrong_password = login(user.email, "wrong password!")
    unknown_email = login("nobody@example.com")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json() == {"detail": "Incorrect email or password.", "code": "invalid_credentials"}


def test_login_keeps_password_exactly_as_typed(client, register, login):
    email = register(password="  spaced password  ")["user"]["email"]
    client.post(f"{API}/auth/logout")
    assert login(email, "spaced password").status_code == 401
    assert login(email, "  spaced password  ").status_code == 200


def test_inactive_account_cannot_sign_in(db, login, make_account):
    user = make_account()
    user.is_active = False
    db.flush()
    assert login(user.email).status_code == 401


def test_login_rotates_csrf_token(client, csrf, make_account, login):
    user = make_account()
    assert login(user.email).json()["csrfToken"] != csrf
    assert client.post(f"{API}/auth/logout", headers={"X-CSRF-Token": csrf}).status_code == 403


def test_refresh_rotates_and_detects_reuse(client, db, register):
    register()
    old_refresh = client.cookies.get("ms_refresh")
    refreshed = client.post(f"{API}/auth/refresh")
    assert refreshed.status_code == 200
    new_refresh = client.cookies.get("ms_refresh")
    assert new_refresh and new_refresh != old_refresh

    # The old token arriving moments later (a second tab racing) is harmless: retry with the new cookies.
    replace_cookie(client, "ms_refresh", old_refresh)
    raced = client.post(f"{API}/auth/refresh")
    assert raced.status_code == 401 and raced.json()["code"] == "refresh_superseded"

    # Long after rotation, the old token means it was copied: the whole sign-in is revoked.
    for row in db.scalars(select(AuthSession).where(AuthSession.revoked_reason == "rotated")):
        row.revoked_at -= timedelta(minutes=5)
    db.flush()
    replayed = client.post(f"{API}/auth/refresh")
    assert replayed.status_code == 401 and replayed.json()["code"] == "session_expired"
    replace_cookie(client, "ms_refresh", new_refresh)
    assert client.post(f"{API}/auth/refresh").status_code == 401  # the legitimate token is dead too
    assert client.get(f"{API}/orders").status_code == 401


def test_logout_ends_the_sign_in_even_for_a_copied_access_token(client, register):
    register()
    access = client.cookies.get("ms_access")
    assert client.get(f"{API}/orders").status_code == 200
    assert client.post(f"{API}/auth/logout").status_code == 204
    assert client.get(f"{API}/auth/session").json()["user"] is None
    replace_cookie(client, "ms_access", access)
    response = client.get(f"{API}/orders")
    assert response.status_code == 401 and response.json()["code"] == "session_expired"


def test_expired_access_token_asks_for_refresh(client, register):
    user_id = register()["user"]["id"]
    family = jwt.decode(client.cookies.get("ms_access"), options={"verify_signature": False})["sid"]
    past = datetime.now(UTC) - timedelta(minutes=1)
    expired = jwt.encode(
        {"sub": str(user_id), "sid": family, "role": "customer", "iss": JWT_ISSUER, "iat": past - timedelta(minutes=15), "exp": past},
        get_settings().jwt_secret.get_secret_value(),
        algorithm=JWT_ALGORITHM,
    )
    replace_cookie(client, "ms_access", expired)
    response = client.get(f"{API}/orders")
    assert response.status_code == 401 and response.json()["code"] == "access_expired"
    assert client.post(f"{API}/auth/refresh").status_code == 200
    assert client.get(f"{API}/orders").status_code == 200


def test_tampered_access_token_is_rejected(client, register):
    register()
    token = client.cookies.get("ms_access")
    header, payload, signature = token.split(".")
    replace_cookie(client, "ms_access", f"{header}.{payload}.{signature[::-1]}")
    assert client.get(f"{API}/orders").json()["code"] == "not_authenticated"


def test_admin_routes_require_admin_role(client, csrf, login, make_account):
    assert client.get(f"{API}/admin/coupons").status_code == 401
    customer = make_account()
    login(customer.email)
    forbidden = client.get(f"{API}/admin/coupons")
    assert forbidden.status_code == 403 and forbidden.json()["code"] == "forbidden"
    assert client.post(f"{API}/admin/coupons", json={"code": "HACK", "discountType": "fixed", "value": 100}).status_code == 403

    client.post(f"{API}/auth/logout")
    admin = make_account(RoleName.ADMIN)
    login(admin.email)
    assert {c["code"] for c in client.get(f"{API}/admin/coupons").json()} >= {"WELCOME10", "FLAT500"}
    created = client.post(
        f"{API}/admin/coupons",
        json={
            "code": "diwali25",
            "discountType": "percent",
            "value": "25",
            "maxDiscountAmount": 5000,
            "endsAt": "2027-11-15T23:59:59+05:30",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["code"] == "DIWALI25" and created.json()["endsAt"] == "2027-11-15T18:29:59Z"
    assert (
        client.post(f"{API}/admin/coupons", json={"code": "DIWALI25", "discountType": "fixed", "value": 1}).json()["code"]
        == "coupon_code_taken"
    )
    assert client.post(f"{API}/admin/coupons", json={"code": "BIG", "discountType": "percent", "value": 150}).status_code == 422
