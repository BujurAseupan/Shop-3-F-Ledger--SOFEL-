"""Audit log hash chain: utuh setelah aksi normal, rusak bila diubah/dihapus langsung di DB."""

from sqlalchemy import text

from app import audit

API = "/api/v1"


def _buat_aktivitas(client, kary_h, menu):
    sid = client.post(f"{API}/shifts", json={"lokasi": "toko"}, headers=kary_h).json()["id"]
    client.post(f"{API}/shifts/{sid}/sales", headers=kary_h,
                json={"items": [{"menu_item_id": menu["Matcha OG"], "qty": 3}]})
    client.post(f"{API}/shifts/{sid}/noncash", headers=kary_h, json={"metode": "qris", "nominal": 12_000})
    return sid


def test_rantai_valid_setelah_aktivitas(client, admin_h, kary_h, menu, db):
    _buat_aktivitas(client, kary_h, menu)
    r = client.get(f"{API}/audit-logs/verify", headers=admin_h).json()
    assert r["valid"] is True and r["checked"] >= 5
    logs = client.get(f"{API}/audit-logs", headers=admin_h).json()
    aksi = {l["aksi"] for l in logs}
    assert {"login", "buka_shift", "create", "seed_admin"} <= aksi
    # tiap baris menunjuk hash baris sebelumnya
    asc = sorted(logs, key=lambda l: l["id"])
    for prev, cur in zip(asc, asc[1:]):
        assert cur["prev_hash"] == prev["hash"]


def test_edit_diam_diam_ketahuan(client, admin_h, kary_h, menu, engine):
    _buat_aktivitas(client, kary_h, menu)
    with engine.begin() as conn:
        target = conn.execute(text("SELECT id FROM audit_logs WHERE tabel='sales' LIMIT 1")).scalar()
        conn.execute(text("UPDATE audit_logs SET data_baru = replace(data_baru, :a, :b) WHERE id=:i"),
                     {"a": '"qty":3', "b": '"qty":1', "i": target})
    r = client.get(f"{API}/audit-logs/verify", headers=admin_h).json()
    assert r["valid"] is False
    assert r["broken_at_id"] == target
    assert "diubah" in r["reason"]


def test_hapus_baris_ketahuan(client, admin_h, kary_h, menu, engine):
    _buat_aktivitas(client, kary_h, menu)
    with engine.begin() as conn:
        ids = [r[0] for r in conn.execute(text("SELECT id FROM audit_logs ORDER BY id"))]
        conn.execute(text("DELETE FROM audit_logs WHERE id=:i"), {"i": ids[2]})
    r = client.get(f"{API}/audit-logs/verify", headers=admin_h).json()
    assert r["valid"] is False and r["broken_at_id"] == ids[3]


def test_void_tercatat_dengan_data_lama_dan_baru(client, admin_h, kary_h, menu):
    sid = _buat_aktivitas(client, kary_h, menu)
    sale = client.get(f"{API}/shifts/{sid}/sales", headers=kary_h).json()[0]
    client.post(f"{API}/sales/{sale['id']}/void", headers=kary_h, json={"alasan": "Pembeli batal"})
    log = client.get(f"{API}/audit-logs", params={"tabel": "sales"}, headers=admin_h).json()[0]
    assert log["aksi"] == "void"
    assert '"status":"aktif"' in log["data_lama"] and '"status":"void"' in log["data_baru"]
    assert "Pembeli batal" in log["data_baru"]


def test_audit_hanya_admin(client, kary_h):
    assert client.get(f"{API}/audit-logs/verify", headers=kary_h).status_code == 403


def test_hash_deterministik(db):
    from app.models import AuditLog
    e = db.query(AuditLog).first()
    assert audit.compute_hash(e) == e.hash
