from tests.conftest import ADMIN, KARYAWAN, KARYAWAN2

API = "/api/v1"


def _uid(client, admin_h, username):
    return next(u["id"] for u in client.get(f"{API}/users", headers=admin_h).json() if u["username"] == username)


def _audit_hapus(client, admin_h):
    logs = client.get(f"{API}/audit-logs", headers=admin_h, params={"tabel": "users"}).json()
    items = logs["items"] if isinstance(logs, dict) else logs
    return [x for x in items if x["aksi"] == "delete"]


def test_hapus_user_tanpa_riwayat_permanen(client, admin_h):
    r = client.post(f"{API}/users", headers=admin_h,
                    json={"nama": "Tes", "username": "tes_hapus", "password": "tes12345"})
    uid = r.json()["id"]
    r = client.delete(f"{API}/users/{uid}", headers=admin_h)
    assert r.status_code == 200 and r.json()["mode"] == "permanen", r.text
    assert all(u["id"] != uid for u in client.get(f"{API}/users", headers=admin_h).json())
    assert client.delete(f"{API}/users/{uid}", headers=admin_h).status_code == 404
    # username bisa dipakai lagi
    r = client.post(f"{API}/users", headers=admin_h,
                    json={"nama": "Tes", "username": "tes_hapus", "password": "tes12345"})
    assert r.status_code == 201
    assert _audit_hapus(client, admin_h)


def test_hapus_user_dengan_riwayat_diarsipkan(client, admin_h, kary_h):
    # kary_h = karyawan sudah login, jadi punya riwayat di audit log
    uid = _uid(client, admin_h, KARYAWAN[0])
    r = client.delete(f"{API}/users/{uid}", headers=admin_h)
    assert r.status_code == 200 and r.json()["mode"] == "arsip", r.text
    assert all(u["id"] != uid for u in client.get(f"{API}/users", headers=admin_h).json())
    # tidak bisa login lagi, token lama ditolak
    assert client.get(f"{API}/auth/me", headers=kary_h).status_code == 401
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": KARYAWAN[1]})
    assert r.status_code == 401
    # tidak bisa diubah/dihapus lagi
    assert client.patch(f"{API}/users/{uid}", json={"aktif": True}, headers=admin_h).status_code == 404
    assert client.delete(f"{API}/users/{uid}", headers=admin_h).status_code == 404
    # username bebas dipakai akun baru
    r = client.post(f"{API}/users", headers=admin_h,
                    json={"nama": "Budi Baru", "username": KARYAWAN[0], "password": "baru12345"})
    assert r.status_code == 201, r.text
    # audit log tetap utuh
    assert client.get(f"{API}/audit-logs/verify", headers=admin_h).json()["valid"] is True


def test_tidak_bisa_hapus_diri_sendiri_dan_karyawan_tidak_boleh(client, admin_h, kary_h):
    admin_id = _uid(client, admin_h, ADMIN[0])
    assert client.delete(f"{API}/users/{admin_id}", headers=admin_h).status_code == 400
    k2 = _uid(client, admin_h, KARYAWAN2[0])
    assert client.delete(f"{API}/users/{k2}", headers=kary_h).status_code == 403
    assert client.delete(f"{API}/users/99999", headers=admin_h).status_code == 404


def test_admin_ganti_username_sendiri(client, admin_h):
    admin_id = _uid(client, admin_h, ADMIN[0])
    r = client.patch(f"{API}/users/{admin_id}", json={"username": "bos_3f"}, headers=admin_h)
    assert r.status_code == 200 and r.json()["username"] == "bos_3f", r.text
    # token lama tetap berlaku, login pakai username baru
    assert client.get(f"{API}/auth/me", headers=admin_h).json()["username"] == "bos_3f"
    assert client.post(f"{API}/auth/login", data={"username": "bos_3f", "password": ADMIN[1]}).status_code == 200
    assert client.post(f"{API}/auth/login", data={"username": ADMIN[0], "password": ADMIN[1]}).status_code == 401
    # bentrok dan format salah ditolak
    assert client.patch(f"{API}/users/{admin_id}", json={"username": KARYAWAN[0]}, headers=admin_h).status_code == 409
    assert client.patch(f"{API}/users/{admin_id}", json={"username": "a b"}, headers=admin_h).status_code == 422
    logs = client.get(f"{API}/audit-logs", headers=admin_h, params={"tabel": "users"}).json()
    assert any(x["aksi"] == "update" and "bos_3f" in (x["data_baru"] or "") for x in logs)
