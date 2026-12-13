"""Bot Telegram: memakai klien Telegram palsu dan Gemini palsu (tanpa jaringan)."""

import re

import pytest
from sqlalchemy import select

from app.enums import ShiftStatus
from app.models import AuditLog, Sale, Shift, TelegramPending, User
from app.telegram import parser
from app.telegram.bot import Bot

CHAT = 555001


class FakeTelegram:
    def __init__(self):
        self.sent, self.edits, self.answers = [], [], []

    def send_message(self, chat_id, text, buttons=None):
        self.sent.append({"chat_id": chat_id, "text": text, "buttons": buttons})
        return {"message_id": len(self.sent)}

    def edit_message(self, chat_id, message_id, text):
        self.edits.append(text)

    def answer_callback(self, callback_id, text=""):
        self.answers.append(text)

    @property
    def last(self):
        return self.sent[-1]["text"]


@pytest.fixture
def tg(db, jam):
    budi = db.scalar(select(User).where(User.username == "budi"))
    budi.telegram_chat_id = str(CHAT)
    db.commit()
    fake = FakeTelegram()
    state = {"gemini": None}
    bot = Bot(db, fake, gemini=lambda text, names: state["gemini"])

    def say(text):
        bot.handle_update({"message": {"chat": {"id": CHAT}, "text": text}})

    def press(ok=True):
        btn = fake.sent[-1]["buttons"][0][0 if ok else 1][1]
        bot.handle_update({"callback_query": {"id": "cb", "data": btn,
                                              "message": {"chat": {"id": CHAT}, "message_id": 1}}})

    return {"bot": bot, "fake": fake, "say": say, "press": press, "state": state, "db": db}


def test_parser_nominal_dan_menu():
    assert parser.parse_money("15rb") == 15_000
    assert parser.parse_money("Rp 250.000") == 250_000
    assert parser.parse_money("1,5jt") == 1_500_000
    assert parser.parse_money("20k") == 20_000
    m = parser.MenuMatcher([(1, "Matcha OG"), (2, "Sie Teh L"), (3, "Sie Teh R"), (4, "Americano")])
    items, unknown = parser.parse_sales("mathca og 5, es teh gede 12, 3 americano, matcha oreo 2", m)
    assert {i["nama"]: i["qty"] for i in items} == {"Matcha OG": 5, "Sie Teh L": 12, "Americano": 3}
    assert unknown == ["matcha oreo 2"]


def test_chat_belum_terdaftar(db, jam):
    fake = FakeTelegram()
    Bot(db, fake).handle_update({"message": {"chat": {"id": 999}, "text": "/start"}})
    assert "999" in fake.last
    Bot(db, fake).handle_update({"message": {"chat": {"id": 999}, "text": "/jual matcha og 1"}})
    assert "belum terdaftar" in fake.last


def test_alur_shift_lengkap_lewat_bot(tg):
    say, press, fake, db = tg["say"], tg["press"], tg["fake"], tg["db"]
    say("/jual matcha og 2")
    assert "Belum ada laci buka" in fake.last

    say("/buka 100rb")
    assert "modal Rp100.000" in fake.last
    press()
    assert "Laci #" in fake.edits[-1]

    say("/jual matcha og 5, sie teh l 12")
    assert "Matcha OG × 5" in fake.last and "Sie Teh L × 12" in fake.last
    assert db.scalar(select(Sale.id)) is None  # belum disimpan sebelum konfirmasi
    press()
    assert "17 cup dicatat, total Rp120.000" in fake.edits[-1]

    say("/nontunai qris 30rb"); press()
    say("/jne 50rb"); press()
    assert "komisi toko Rp10.000" in fake.edits[-1]
    say("/belanja es batu 10rb"); press()
    assert "es batu Rp10.000" in fake.edits[-1]

    say("/tutup 30rb 200rb")
    press()
    out = fake.edits[-1]
    assert "Selisih: <b>Rp0</b>" in out
    shift = db.scalar(select(Shift))
    db.refresh(shift)
    assert shift.status == ShiftStatus.tutup and shift.selisih == 0

    sumber = {a.sumber.value for a in db.scalars(select(AuditLog).where(AuditLog.tabel == "sales"))}
    assert sumber == {"telegram"}


def test_batal_tidak_menyimpan(tg):
    tg["say"]("/buka 0"); tg["press"]()
    tg["say"]("/jual americano 3")
    tg["press"](ok=False)
    assert "Dibatalkan" in tg["fake"].edits[-1]
    assert tg["db"].scalar(select(Sale.id)) is None
    # tombol yang sama tidak bisa dipakai lagi
    tg["press"]()
    assert tg["fake"].answers[-1] == "Sudah diproses"


def test_chat_bebas_pakai_gemini(tg):
    tg["say"]("/buka 50rb"); tg["press"]()
    tg["state"]["gemini"] = {
        "jual": [{"menu": "Matcha OG", "qty": 5}, {"menu": "Sie Teh R", "qty": 12}],
        "belanja": [{"kategori": "es_batu", "nominal": 15000, "keterangan": "es batu"}],
        "nontunai": [], "jne": [], "tidak_dipahami": ["donat 2"],
    }
    tg["say"]("tadi laku matcha og 5 sama es teh 12, beli es batu 15rb, donat 2")
    txt = tg["fake"].last
    assert "Matcha OG × 5" in txt and "Sie Teh R × 12" in txt and "Rp15.000" in txt and "donat 2" in txt
    tg["press"]()
    assert any("cup dicatat" in line for line in tg["fake"].edits[-1].splitlines())
    assert any("Belanja es batu" in line for line in tg["fake"].edits[-1].splitlines())


def test_chat_bebas_cadangan_tanpa_gemini(tg):
    tg["say"]("/buka 50rb"); tg["press"]()
    tg["state"]["gemini"] = None  # Gemini gagal / kuota habis
    tg["say"]("laku americano 2 dan thai tea 3, qris 20rb")
    txt = tg["fake"].last
    assert "Americano × 2" in txt and "Thai Tea × 3" in txt and "QRIS: Rp20.000" in txt


def test_di_luar_jam_akses_ditolak(tg, jam):
    jam(23, 45)
    tg["say"]("/stok")
    assert "Di luar jam akses" in tg["fake"].last


def test_laporan_hanya_admin(tg):
    tg["say"]("/laporan")
    assert "hanya untuk admin" in tg["fake"].last


def test_webhook_tolak_secret_salah(client, monkeypatch):
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "telegram_bot_token", "123:abc")
    r = client.post("/api/v1/telegram/webhook", json={}, headers={"X-Telegram-Bot-Api-Secret-Token": "salah"})
    assert r.status_code == 403
    monkeypatch.setattr(s, "telegram_bot_token", None)
    assert client.post("/api/v1/telegram/webhook", json={}).status_code == 404


def test_webhook_end_to_end(client, db, monkeypatch):
    """Update Telegram lewat endpoint webhook asli (dengan secret) sampai data tersimpan."""
    from app.config import get_settings
    from app.routers import telegram as tg_router

    s = get_settings()
    monkeypatch.setattr(s, "telegram_bot_token", "123:abc")
    fake = FakeTelegram()
    monkeypatch.setattr(tg_router, "get_client", lambda: fake)
    monkeypatch.setattr("app.telegram.bot.parse_with_gemini", lambda text, names: None)
    budi = db.scalar(select(User).where(User.username == "budi"))
    budi.telegram_chat_id = str(CHAT)
    db.commit()
    hdr = {"X-Telegram-Bot-Api-Secret-Token": s.telegram_secret_token}
    assert re.fullmatch(r"[A-Za-z0-9_-]{1,256}", s.telegram_secret_token)

    def send(text):
        r = client.post("/api/v1/telegram/webhook", headers=hdr,
                        json={"update_id": 1, "message": {"chat": {"id": CHAT}, "text": text}})
        assert r.status_code == 200

    def press():
        data = fake.sent[-1]["buttons"][0][0][1]
        r = client.post("/api/v1/telegram/webhook", headers=hdr, json={"update_id": 2, "callback_query": {
            "id": "c", "data": data, "message": {"chat": {"id": CHAT}, "message_id": 9}}})
        assert r.status_code == 200

    send("/buka 50rb"); press()
    send("/jual americano 4"); press()
    assert "4 cup dicatat, total Rp40.000" in fake.edits[-1]
    db.expire_all()
    assert db.scalar(select(Sale.qty)) == 4


def test_admin_tautkan_karyawan_lewat_bot(db, jam):
    admin = db.scalar(select(User).where(User.username == "admin"))
    admin.telegram_chat_id = "1000"
    db.commit()
    fake = FakeTelegram()
    bot = Bot(db, fake, gemini=lambda t, n: None)

    def say(chat, text):
        bot.handle_update({"message": {"chat": {"id": chat}, "text": text}})

    say(2000, "/jual americano 1")
    assert "belum terdaftar" in fake.last
    say(1000, "/tautkan sari 2000")
    assert "terhubung ke chat 2000" in fake.sent[-2]["text"]
    assert fake.sent[-1]["chat_id"] == "2000"  # sapaan dikirim ke karyawan
    say(2000, "/stok")
    assert "Stok cup" in fake.last
    say(1000, "/tautkan budi 2000")
    assert "sudah dipakai akun 'sari'" in fake.last
    say(2000, "/tautkan budi 3000")  # karyawan tidak boleh
    assert "hanya untuk admin" in fake.last


def test_bot_menolak_nominal_tidak_wajar(db, jam):
    sari = db.scalar(select(User).where(User.username == "sari"))
    sari.telegram_chat_id = "555"
    db.commit()
    fake = FakeTelegram()
    bot = Bot(db, fake, gemini=lambda t, n: None)
    bot.handle_update({"message": {"chat": {"id": 555}, "text": "/buka 5000jt"}})
    assert "di luar batas" in fake.last
    assert db.scalar(select(TelegramPending)) is None


def test_chat_bebas_buka_jual_qris_void_tutup_tanpa_perintah(tg):
    """Semua aksi utama lewat bahasa sehari-hari (parser cadangan, Gemini mati)."""
    say, press, fake, db = tg["say"], tg["press"], tg["fake"], tg["db"]
    say("pagi, buka laci ya modal 100rb")
    assert "Buka laci toko" in fake.last
    press()
    shift = db.scalar(select(Shift).where(Shift.status == ShiftStatus.buka))
    assert shift.modal_awal == 100_000

    say("laku matcha og 2 qris sama americano 1")
    assert "Matcha OG × 2 — QRIS" in fake.last and "Americano × 1 — Tunai" in fake.last
    press()
    sales = db.scalars(select(Sale).where(Sale.shift_id == shift.id)).all()
    assert {s.metode_bayar.value for s in sales} == {"qris", "tunai"}

    say("batalin americano tadi salah input")
    assert "Batalkan (void) penjualan Americano" in fake.last
    press()
    americano = next(s for s in sales if s.metode_bayar.value == "tunai")
    db.refresh(americano)
    assert americano.status.value == "void"

    say("ringkasan dong")
    assert "Laci #" in fake.last and "Nontunai: Rp24.000" in fake.last

    say("tutup laci 200rb")  # angka tidak jelas → minta ulang, tidak menebak
    assert "sebutkan dua angka" in fake.last
    say("tutup laci, sisa di laci 100rb setor 0")
    assert "Uang sisa di laci: Rp100.000" in fake.last
    press()
    db.refresh(shift)
    assert shift.status == ShiftStatus.tutup and shift.selisih == 0  # QRIS tidak masuk laci


def test_perintah_jual_dengan_cara_bayar_dan_void(tg):
    say, press, fake, db = tg["say"], tg["press"], tg["fake"], tg["db"]
    say("/buka 0")
    press()
    say("/jual matcha og 1, sie teh l 2, bayar gofood")
    assert fake.last.count("GoFood") == 2
    press()
    say("/void sie teh l")
    assert "Sie Teh L × 2 (gofood)" in fake.last
    press()
    s = db.scalar(select(Sale).where(Sale.qty == 2))
    assert s.status.value == "void"


def test_gemini_buka_dan_bayar_dipakai(tg):
    say, press, fake, db, state = tg["say"], tg["press"], tg["fake"], tg["db"], tg["state"]
    state["gemini"] = {"jual": [], "belanja": [], "nontunai": [], "jne": [], "tidak_dipahami": [],
                       "buka": {"modal": 50_000, "lokasi": "toko"}}
    say("halo aku mulai jaga, uang di laci 50 ribu")
    assert "modal Rp50.000" in fake.last
    press()
    state["gemini"] = {"jual": [{"menu": "Matcha OG", "qty": 3, "bayar": "grabfood"}], "belanja": [],
                       "nontunai": [], "jne": [], "tidak_dipahami": []}
    say("tiga matcha og dari grab")
    assert "Matcha OG × 3 — GrabFood" in fake.last
