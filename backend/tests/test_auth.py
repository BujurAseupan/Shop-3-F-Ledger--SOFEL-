from tests.conftest import ADMIN, KARYAWAN

API = "/api/v1"


def test_login_benar_dan_salah(client):
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": KARYAWAN[1]})
    assert r.status_code == 200 and r.json()["role"] == "karyawan"
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": "salah"})
    assert r.status_code == 401


def test_tanpa_token_atau_token_palsu(client):
    assert client.get(f"{API}/auth/me").status_code == 401
    assert client.get(f"{API}/auth/me", headers={"Authorization": "Bearer abc.def.ghi"}).status_code == 401


def test_karyawan_di_luar_jam_akses(client, jam):
    jam(23, 30)
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": KARYAWAN[1]})
    assert r.status_code == 403
    r = client.post(f"{API}/auth/login", data={"username": ADMIN[0], "password": ADMIN[1]})
    assert r.status_code == 200


def test_token_karyawan_ditolak_saat_jam_akses_habis(client, kary_h, jam):
    assert client.get(f"{API}/auth/me", headers=kary_h).status_code == 200
    jam(5, 0)
    assert client.get(f"{API}/auth/me", headers=kary_h).status_code == 403


def test_jam_akses_lewat_tengah_malam(client, admin_h, jam):
    client.put(f"{API}/settings/jam_akses_mulai", json={"value": "16:00"}, headers=admin_h)
    client.put(f"{API}/settings/jam_akses_selesai", json={"value": "02:00"}, headers=admin_h)
    jam(1, 0)
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": KARYAWAN[1]})
    assert r.status_code == 200
    jam(10, 0)
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": KARYAWAN[1]})
    assert r.status_code == 403


def test_karyawan_tidak_bisa_endpoint_admin(client, kary_h):
    for path in ("/users", "/reports/harian", "/jne/kewajiban", "/audit-logs"):
        assert client.get(f"{API}{path}", headers=kary_h).status_code == 403, path
    r = client.post(f"{API}/menu/items", headers=kary_h,
                    json={"category_id": 1, "nama": "Menu Iseng", "harga": 1000})
    assert r.status_code == 403
    assert client.put(f"{API}/settings/hpp_persen", json={"value": "10"}, headers=kary_h).status_code == 403


def test_user_nonaktif_tidak_bisa_masuk(client, admin_h, kary_h):
    users = client.get(f"{API}/users", headers=admin_h).json()
    uid = next(u["id"] for u in users if u["username"] == KARYAWAN[0])
    assert client.patch(f"{API}/users/{uid}", json={"aktif": False}, headers=admin_h).status_code == 200
    assert client.get(f"{API}/auth/me", headers=kary_h).status_code == 401
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": KARYAWAN[1]})
    assert r.status_code == 401


def test_setting_tidak_valid(client, admin_h):
    assert client.put(f"{API}/settings/hpp_persen", json={"value": "150"}, headers=admin_h).status_code == 422
    assert client.put(f"{API}/settings/tidak_ada", json={"value": "1"}, headers=admin_h).status_code == 422


def test_brute_force_dikunci_sementara(client):
    for _ in range(5):
        r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": "tebak"})
        assert r.status_code == 401
    # password benar pun ditolak selama dikunci
    r = client.post(f"{API}/auth/login", data={"username": KARYAWAN[0], "password": KARYAWAN[1]})
    assert r.status_code == 429
    # username lain tidak terpengaruh
    assert client.post(f"{API}/auth/login", data={"username": ADMIN[0], "password": ADMIN[1]}).status_code == 200


def test_password_tidak_bocor_di_respons_user(client, admin_h):
    users = client.get(f"{API}/users", headers=admin_h).json()
    assert all("password_hash" not in u for u in users)


def test_audit_tidak_menyimpan_hash_password(client, admin_h):
    client.post(f"{API}/users", headers=admin_h,
                json={"nama": "Uji", "username": "ujiaudit", "password": "rahasia123"})
    logs = client.get(f"{API}/audit-logs", params={"tabel": "users"}, headers=admin_h).json()
    assert all("password" not in (l["data_baru"] or "") or "password_diganti" in (l["data_baru"] or "") for l in logs)
    assert all("$2b$" not in (l["data_baru"] or "") for l in logs)
