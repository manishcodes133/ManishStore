"""The signed-in customer's account: profile, password change and the saved address book."""

from sqlalchemy import select

from app.models import AuthSession
from app.models.enums import RoleName
from app.tests.conftest import API, PASSWORD, use_session

ADDRESS = {
    "fullName": "Asha Verma",
    "phone": "9876543210",
    "line1": "12 MG Road",
    "city": "Bengaluru",
    "state": "Karnataka",
    "postalCode": "560001",
}


def test_account_endpoints_need_a_signed_in_customer(client):
    assert client.get(f"{API}/account/addresses").status_code == 401
    assert client.patch(f"{API}/account/profile", json={"fullName": "X"}).status_code == 403  # no CSRF token yet


def test_profile_update_normalises_name_and_phone(client, register):
    register()
    response = client.patch(f"{API}/account/profile", json={"fullName": "  Asha   K  Verma ", "phone": "+919876543210"})
    assert response.status_code == 200, response.text
    assert response.json()["fullName"] == "Asha K Verma" and response.json()["phone"] == "+919876543210"
    assert client.get(f"{API}/auth/session").json()["user"]["fullName"] == "Asha K Verma"


def test_profile_rejects_a_bad_phone_number(client, register):
    register()
    response = client.patch(f"{API}/account/profile", json={"fullName": "Asha", "phone": "12345"})
    assert response.status_code == 422


def test_password_change_needs_the_current_password(client, register):
    register()
    wrong = client.post(f"{API}/account/password", json={"currentPassword": "not-it-at-all", "newPassword": "brand new pass"})
    assert wrong.status_code == 422 and wrong.json()["code"] == "current_password_wrong"


def test_password_change_signs_out_other_browsers(client, db, register, login):
    user = register()["user"]
    before = db.scalar(select(AuthSession).where(AuthSession.user_id == user["id"]).limit(1))
    assert before is not None

    response = client.post(f"{API}/account/password", json={"currentPassword": PASSWORD, "newPassword": "brand new pass"})
    assert response.status_code == 200, response.text
    assert response.json()["user"]["email"] == user["email"]  # this browser stays signed in
    use_session(client, response.json())

    db.expire_all()
    active = db.scalars(select(AuthSession).where(AuthSession.user_id == user["id"], AuthSession.revoked_at.is_(None))).all()
    assert len(active) == 1  # only the sign-in this browser just got

    client.post(f"{API}/auth/logout")
    assert login(user["email"], PASSWORD).status_code == 401
    assert login(user["email"], "brand new pass").status_code == 200


def test_first_address_is_the_default_and_a_new_default_moves_it(client, register):
    register()
    first = client.post(f"{API}/account/addresses", json=ADDRESS).json()
    assert first["isDefault"] is True

    second = client.post(f"{API}/account/addresses", json={**ADDRESS, "line1": "4 Brigade Road", "isDefault": True}).json()
    assert second["isDefault"] is True
    saved = client.get(f"{API}/account/addresses").json()
    assert [a["isDefault"] for a in saved] == [True, False]
    assert saved[0]["id"] == second["id"]


def test_edit_set_default_and_delete_keep_one_default(client, register):
    register()
    a = client.post(f"{API}/account/addresses", json=ADDRESS).json()
    b = client.post(f"{API}/account/addresses", json={**ADDRESS, "line1": "9 Church Street"}).json()

    edited = client.patch(f"{API}/account/addresses/{b['id']}", json={**ADDRESS, "line1": "10 Church Street", "line2": "Near the park"})
    assert edited.status_code == 200 and edited.json()["line1"] == "10 Church Street" and edited.json()["line2"] == "Near the park"

    assert client.post(f"{API}/account/addresses/{b['id']}/default").json()["isDefault"] is True
    assert client.delete(f"{API}/account/addresses/{b['id']}").status_code == 204

    remaining = client.get(f"{API}/account/addresses").json()
    assert [(x["id"], x["isDefault"]) for x in remaining] == [(a["id"], True)]


def test_addresses_are_private_to_their_owner(client, register):
    register(email="owner@example.com")
    address = client.post(f"{API}/account/addresses", json=ADDRESS).json()

    register(email="someone.else@example.com")  # now signed in as the other customer
    assert client.patch(f"{API}/account/addresses/{address['id']}", json=ADDRESS).status_code == 404
    assert client.delete(f"{API}/account/addresses/{address['id']}").status_code == 404
    assert client.get(f"{API}/account/addresses").json() == []


def test_address_book_has_a_limit(client, register):
    register()
    for i in range(10):
        assert client.post(f"{API}/account/addresses", json={**ADDRESS, "line1": f"{i} Test Lane"}).status_code == 201
    eleventh = client.post(f"{API}/account/addresses", json=ADDRESS)
    assert eleventh.status_code == 422 and eleventh.json()["code"] == "address_limit"


def test_address_validation_matches_checkout(client, register):
    register()
    response = client.post(f"{API}/account/addresses", json={**ADDRESS, "postalCode": "12345"})
    assert response.status_code == 422


def test_admin_accounts_can_use_the_same_address_book(client, make_account, login):
    admin = make_account(RoleName.ADMIN)
    assert login(admin.email).status_code == 200
    assert client.post(f"{API}/account/addresses", json=ADDRESS).status_code == 201
