"""Logika bot Telegram SOFEL.

Semua aksi yang mengubah data melewati konfirmasi tombol (Ya/Batal), lalu dijalankan
dengan fungsi API yang sama seperti web, sehingga aturan, validasi, dan audit log
identik. Audit log mencatat sumber = telegram.
"""

import json
import logging
from datetime import timedelta

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import audit
from app.config import get_settings
from app.enums import AuditSumber, Lini, Lokasi, RecordStatus, Role, ShiftStatus, SumberDana
from app.models import ExpeditionDeposit, Expense, MenuItem, NoncashPayment, Sale, Shift, TelegramPending, User
from app.routers import cups as cups_router
from app.routers import expenses as expenses_router
from app.routers import jne as jne_router
from app.routers import sales as sales_router
from app.routers import shifts as shifts_router
from app.schemas import MAX_RUPIAH, VoidRequest, DepositIn, ExpenseIn, NoncashIn, SaleLine, SalesTallyIn, ShiftClose, ShiftOpen
from app.services.reports import laporan_periode
from app.services.settings_service import within_access_hours
from app.telegram import parser
from app.telegram.gemini import parse_with_gemini
from app import timeutil
from app.timeutil import today_local, utcnow

log = logging.getLogger(__name__)

PENDING_TTL = timedelta(minutes=15)

BANTUAN = """<b>Perintah SOFEL</b> (laci dipakai bersama semua karyawan hari ini)
/buka 100rb — buka laci hari ini (modal awal)
/jual matcha og 5, sie teh l 12 — penjualan tunai
/jual matcha og 2 qris — penjualan nontunai (qris / gofood / grabfood)
/nontunai qris 30rb — penyesuaian uang nontunai tanpa menu
/belanja es batu 15rb — belanja dari laci
/jne 50rb — uang JNE tunai masuk laci (/jne qris 50rb untuk QRIS)
/void matcha og — batalkan input penjualan terakhir Anda untuk menu itu
/tutup 30rb 200rb — tutup laci: uang sisa di laci, lalu setoran
/ringkas — angka laci berjalan
/stok — stok cup
/laporan — laporan hari ini (admin)
/tautkan budi 123456789 — hubungkan akun karyawan ke Chat ID Telegram (admin)

Semua bisa lewat chat biasa, misal: <i>buka laci modal 100rb</i>, <i>laku matcha og 5 sama es teh 12 qris</i>,
<i>beli es batu 15rb</i>, <i>batalin matcha og tadi</i>, <i>tutup laci, sisa 200rb setor 300rb</i>.
Semua input dikonfirmasi dulu sebelum disimpan."""


LABEL_BAYAR = {"tunai": "Tunai", "qris": "QRIS", "gofood": "GoFood", "grabfood": "GrabFood"}


def rp(n: int | None) -> str:
    if n is None:
        return "-"
    s = f"{abs(n):,}".replace(",", ".")
    return f"-Rp{s}" if n < 0 else f"Rp{s}"


class BotError(Exception):
    pass


class Bot:
    def __init__(self, db: Session, client, gemini=parse_with_gemini):
        self.db = db
        self.client = client
        self.gemini = gemini

    # ---------- entry point ----------
    def handle_update(self, update: dict) -> None:
        token = audit.current_source.set(AuditSumber.telegram)
        try:
            if "callback_query" in update:
                self._handle_callback(update["callback_query"])
            elif "message" in update and "text" in update["message"]:
                self._handle_message(update["message"])
        finally:
            audit.current_source.reset(token)

    # ---------- helpers ----------
    def _user(self, chat_id) -> User | None:
        return self.db.scalar(select(User).where(User.telegram_chat_id == str(chat_id)))

    def _allowed(self, user: User | None) -> str | None:
        if user is None:
            return None
        if not user.aktif:
            return "Akun Anda nonaktif."
        if (user.role == Role.karyawan and get_settings().enforce_access_hours
                and not within_access_hours(self.db, timeutil.now_local().time())):
            return "Di luar jam akses karyawan."
        return ""

    def _open_shift(self, user: User) -> Shift | None:
        """Laci dipakai bersama: sesi buka mana pun (toko dulu)."""
        return shifts_router.find_open_shift(self.db)

    def _require_shift(self, user: User) -> Shift:
        s = self._open_shift(user)
        if s is None:
            raise BotError("Belum ada laci buka hari ini. Ketik /buka 100rb dulu (100rb = modal laci).")
        return s

    def _matcher(self) -> parser.MenuMatcher:
        rows = self.db.execute(select(MenuItem.id, MenuItem.nama).where(MenuItem.aktif.is_(True))).all()
        return parser.MenuMatcher([(i, n) for i, n in rows])

    # ---------- messages ----------
    def _handle_message(self, msg: dict) -> None:
        chat_id = msg["chat"]["id"]
        text = msg["text"].strip()
        cmd, _, arg = text.partition(" ")
        cmd = cmd.split("@")[0].lower() if cmd.startswith("/") else ""
        arg = arg.strip()

        user = self._user(chat_id)
        if cmd in ("/start", "/id"):
            if user is None:
                log.info("Chat %s belum terdaftar mengirim /start", chat_id)
                self.client.send_message(chat_id, (
                    f"Halo! Chat ID Anda: <code>{chat_id}</code>\n"
                    "Minta admin mendaftarkan ID ini di akun SOFEL Anda (field telegram_chat_id)."))
            else:
                self.client.send_message(chat_id, f"Halo {user.nama}! Akun terhubung.\n\n{BANTUAN}")
            return
        denied = self._allowed(user)
        if denied is None:
            self.client.send_message(chat_id, "Akun Telegram ini belum terdaftar. Ketik /start untuk melihat Chat ID.")
            return
        if denied:
            self.client.send_message(chat_id, denied)
            return

        try:
            handler = {
                "/bantuan": lambda: self.client.send_message(chat_id, BANTUAN),
                "/help": lambda: self.client.send_message(chat_id, BANTUAN),
                "/buka": lambda: self._cmd_buka(chat_id, user, arg),
                "/jual": lambda: self._cmd_jual(chat_id, user, arg),
                "/nontunai": lambda: self._cmd_nontunai(chat_id, user, arg),
                "/belanja": lambda: self._cmd_belanja(chat_id, user, arg),
                "/jne": lambda: self._cmd_jne(chat_id, user, arg),
                "/tutup": lambda: self._cmd_tutup(chat_id, user, arg),
                "/ringkas": lambda: self._cmd_ringkas(chat_id, user),
                "/stok": lambda: self._cmd_stok(chat_id),
                "/laporan": lambda: self._cmd_laporan(chat_id, user),
                "/batal": lambda: self._cancel_all(chat_id),
                "/tautkan": lambda: self._cmd_tautkan(chat_id, user, arg),
                "/void": lambda: self._cmd_void(chat_id, user, arg),
            }.get(cmd)
            if handler:
                handler()
            elif cmd:
                self.client.send_message(chat_id, "Perintah tidak dikenal. Ketik /bantuan.")
            else:
                self._free_text(chat_id, user, text)
        except BotError as e:
            self.client.send_message(chat_id, str(e))

    def _cmd_buka(self, chat_id, user, arg):
        lokasi = Lokasi.cfd if "cfd" in arg.lower() else Lokasi.toko
        s = shifts_router.find_open_shift(self.db, lokasi)
        if s:
            raise BotError(f"Laci {lokasi.value} sudah dibuka hari ini (sesi #{s.id}). Langsung catat penjualan saja.")
        modal = parser.parse_money(arg) if arg else 0
        self._propose(chat_id, user, [{"type": "buka", "modal": modal or 0, "lokasi": lokasi.value}])

    def _cmd_jual(self, chat_id, user, arg):
        if not arg:
            raise BotError("Format: /jual matcha og 5, sie teh l 12")
        self._require_shift(user)
        items, unknown = parser.parse_sales(arg, self._matcher())
        if not items:
            raise BotError("Menu tidak dikenali: " + ", ".join(unknown))
        self._propose(chat_id, user, [{"type": "jual", "items": items}], unknown)

    def _cmd_void(self, chat_id, user, arg):
        if not arg:
            raise BotError("Format: /void matcha og  (atau /void qris, /void belanja, /void jne)")
        niat = parser.parse_intents("void " + arg, self._matcher())
        self._propose(chat_id, user, [self._resolve_void(user, v) for v in niat.get("void") or []])

    def _resolve_void(self, user: User, v: dict) -> dict:
        """Cari baris aktif terakhir milik user ini (admin: siapa pun) di laci yang buka."""
        shift = self._require_shift(user)
        jenis = v.get("jenis") or "jual"
        model, label = {"jual": (Sale, "penjualan"), "nontunai": (NoncashPayment, "nontunai"),
                        "belanja": (Expense, "belanja"), "jne": (ExpeditionDeposit, "uang JNE")}[jenis]
        q = select(model).where(model.shift_id == shift.id, model.status == RecordStatus.aktif)
        if user.role != Role.admin:
            q = q.where(model.created_by == user.id)
        nama_menu = None
        if jenis == "jual" and v.get("menu"):
            mm = self._matcher().match(str(v["menu"]))
            if mm is None:
                raise BotError(f"Menu '{v['menu']}' tidak dikenali.")
            q = q.where(Sale.menu_item_id == mm.id)
            nama_menu = mm.nama
        row = self.db.scalar(q.order_by(model.id.desc()))
        if row is None:
            raise BotError(f"Tidak ada input {label}{' ' + nama_menu if nama_menu else ''} milik Anda di laci ini.")
        if jenis == "jual":
            nama = nama_menu or self.db.get(MenuItem, row.menu_item_id).nama
            ket = f"{nama} × {row.qty} ({row.metode_bayar.value}) {rp(row.subtotal)}"
        else:
            ket = f"{rp(row.nominal)}"
        return {"type": "void", "jenis": jenis, "id": row.id, "ket": f"{label} {ket}",
                "alasan": (v.get("alasan") or "dibatalkan lewat Telegram")[:200]}

    def _cmd_nontunai(self, chat_id, user, arg):
        self._require_shift(user)
        nc = parser.parse_noncash(arg)
        if not nc:
            raise BotError("Format: /nontunai qris 30rb (metode: qris, gofood, grabfood)")
        self._propose(chat_id, user, [{"type": "nontunai", **nc}])

    def _cmd_belanja(self, chat_id, user, arg):
        self._require_shift(user)
        ex = parser.parse_expense(arg)
        if not ex:
            raise BotError("Format: /belanja es batu 15rb")
        self._propose(chat_id, user, [{"type": "belanja", **ex}])

    def _cmd_jne(self, chat_id, user, arg):
        n = parser.parse_money(arg)
        if not n:
            raise BotError("Format: /jne 50rb (tunai) atau /jne qris 50rb")
        metode = "qris" if "qris" in arg.lower() else "cash"
        if metode == "cash":
            self._require_shift(user)
        self._propose(chat_id, user, [{"type": "jne", "metode": metode, "nominal": n}])

    def _cmd_tutup(self, chat_id, user, arg):
        self._require_shift(user)
        angka = parser.parse_money_list(arg)
        if len(angka) != 2:
            raise BotError("Format: /tutup [uang sisa di laci] [setoran]\nContoh: /tutup 30rb 200rb")
        self._propose(chat_id, user, [{"type": "tutup", "uang_fisik": angka[0], "setoran": angka[1]}])

    def _cmd_ringkas(self, chat_id, user):
        shift = self._require_shift(user)
        r = shifts_router.build_summary(self.db, shift, user)
        lines = [f"<b>Laci #{shift.id}</b> ({shift.lokasi.value}, {shift.tanggal})",
                 f"Modal awal: {rp(r.modal_awal)}", f"Penjualan: {rp(r.penjualan)}",
                 f"Nontunai: {rp(r.nontunai)}", f"Penjualan tunai: {rp(r.penjualan_tunai)}",
                 f"JNE tunai: {rp(r.jne_tunai)}", f"Belanja dari laci: {rp(r.pengeluaran_laci)}"]
        if r.laci_seharusnya is not None:
            lines.append(f"Laci sebelum setoran: {rp(r.laci_seharusnya)}")
        self.client.send_message(chat_id, "\n".join(lines))

    def _cmd_stok(self, chat_id):
        rows = cups_router.current_stock(self.db)
        self.client.send_message(chat_id, "<b>Stok cup</b>\n" + "\n".join(f"{r.nama}: {r.stok}" for r in rows))

    def _cmd_laporan(self, chat_id, user):
        if user.role != Role.admin:
            raise BotError("Laporan hanya untuk admin.")
        t = today_local()
        r = laporan_periode(self.db, t, t, top_n=3)
        f, e, lini = r["fnb"], r["ekspedisi"], r["laba_per_lini"]
        top = ", ".join(f"{m['nama']} ({m['qty']})" for m in f["menu_terlaris"]) or "-"
        self.client.send_message(chat_id, "\n".join([
            f"<b>Laporan {t}</b>",
            f"Penjualan FnB: {rp(f['penjualan'])} ({f['cup_terjual']} cup)",
            f"Tunai {rp(f['penjualan_tunai'])} · Nontunai {rp(f['nontunai'])}",
            f"Laba kotor FnB: {rp(f['laba_kotor'])}",
            f"Uang JNE: {rp(e['uang_masuk'])} (komisi {rp(e['komisi_toko'])})",
            f"Pengeluaran: {rp(r['pengeluaran']['total'])}",
            f"Laba bersih: {rp(lini['laba_bersih'])}",
            f"Selisih laci: {rp(r['kas']['total_selisih_laci'])} · shift belum tutup: {r['kas']['shift_belum_ditutup']}",
            f"Terlaris: {top}",
        ]))

    def _cmd_tautkan(self, chat_id, user, arg):
        if user.role != Role.admin:
            raise BotError("Menautkan akun hanya untuk admin.")
        parts = arg.split()
        if len(parts) != 2 or not parts[1].lstrip("-").isdigit():
            raise BotError("Format: /tautkan <username> <chat_id>\nChat ID didapat orang itu dengan mengirim /start ke bot.")
        username, target = parts
        target_user = self.db.scalar(select(User).where(User.username == username))
        if target_user is None:
            raise BotError(f"User '{username}' tidak ditemukan. Buat dulu lewat web/Swagger (POST /users).")
        other = self._user(target)
        if other is not None and other.id != target_user.id:
            raise BotError(f"Chat ID itu sudah dipakai akun '{other.username}'.")
        lama = audit.snapshot(target_user)
        target_user.telegram_chat_id = target
        self.db.flush()
        audit.record(self.db, user_id=user.id, aksi="link_telegram", tabel="users", record_id=target_user.id,
                     data_lama=lama, data_baru=audit.snapshot(target_user))
        self.db.commit()
        self.client.send_message(chat_id, f"✅ Akun {target_user.username} ({target_user.role.value}) terhubung ke chat {target}.")
        try:
            self.client.send_message(target, f"Halo {target_user.nama}! Akun SOFEL Anda sudah terhubung.\n\n{BANTUAN}")
        except Exception:
            log.warning("Gagal mengirim sapaan ke chat %s", target)

    # ---------- chat bebas ----------
    def _free_text(self, chat_id, user, text):
        matcher = self._matcher()
        names = [n for _, n, _ in matcher.items]
        data = self.gemini(text, names)
        sumber = "Gemini"
        if data is None:
            data = parser.parse_free_text(text, matcher)
            sumber = "parser cadangan"
        info = data.get("info")
        if info in ("ringkas", "stok", "laporan", "bantuan") and not any(
                data.get(k) for k in ("jual", "belanja", "nontunai", "jne", "buka", "tutup", "void")):
            {"ringkas": lambda: self._cmd_ringkas(chat_id, user), "stok": lambda: self._cmd_stok(chat_id),
             "laporan": lambda: self._cmd_laporan(chat_id, user),
             "bantuan": lambda: self.client.send_message(chat_id, BANTUAN)}[info]()
            return
        actions, unknown = self._actions_from_parsed(data, matcher, user)
        if not actions:
            raise BotError("Maaf, saya tidak menangkap transaksi di pesan itu. Ketik /bantuan untuk contoh.")
        membuka = any(a["type"] == "buka" for a in actions)
        needs_shift = any(a["type"] not in ("jne", "buka") or a.get("metode") == "cash" for a in actions)
        if needs_shift and not membuka:
            self._require_shift(user)
        log.info("chat bebas diproses oleh %s", sumber)
        self._propose(chat_id, user, actions, unknown)

    def _actions_from_parsed(self, data: dict, matcher: parser.MenuMatcher,
                             user: User | None = None) -> tuple[list[dict], list[str]]:
        actions: list[dict] = []
        unknown = [str(u) for u in data.get("tidak_dipahami") or []]
        buka = data.get("buka") or None
        if buka:
            lokasi = buka.get("lokasi") if buka.get("lokasi") in ("toko", "cfd") else "toko"
            if shifts_router.find_open_shift(self.db, Lokasi(lokasi)):
                raise BotError(f"Laci {lokasi} sudah dibuka hari ini. Langsung catat penjualan saja.")
            actions.append({"type": "buka", "modal": int(buka.get("modal") or 0), "lokasi": lokasi})
        for v in data.get("void") or []:
            actions.append(self._resolve_void(user, v))
        items: dict[tuple, dict] = {}
        for j in data.get("jual") or []:
            mid = j.get("menu_item_id")
            nama = j.get("nama")
            if mid is None:
                mm = matcher.match(str(j.get("menu", "")))
                if mm is None:
                    unknown.append(f"{j.get('menu')} {j.get('qty')}")
                    continue
                mid, nama = mm.id, mm.nama
            qty = int(j.get("qty") or 0)
            if qty <= 0:
                continue
            metode = j.get("metode") or j.get("bayar") or "tunai"
            if metode not in ("tunai", "qris", "gofood", "grabfood"):
                metode = "tunai"
            it = items.setdefault((mid, metode), {"menu_item_id": mid, "nama": nama, "qty": 0, "metode": metode})
            it["qty"] += qty
        if items:
            actions.append({"type": "jual", "items": list(items.values())})
        for b in data.get("belanja") or []:
            if int(b.get("nominal") or 0) > 0:
                actions.append({"type": "belanja", "kategori": b.get("kategori", "bahan_baku"),
                                "nominal": int(b["nominal"]), "keterangan": b.get("keterangan")})
        for n in data.get("nontunai") or []:
            if int(n.get("nominal") or 0) > 0:
                actions.append({"type": "nontunai", "metode": n["metode"], "nominal": int(n["nominal"])})
        for d in data.get("jne") or []:
            if int(d.get("nominal") or 0) > 0:
                actions.append({"type": "jne", "metode": d.get("metode", "cash"), "nominal": int(d["nominal"])})
        tutup = data.get("tutup") or None
        if tutup:
            sisa, setor = tutup.get("uang_sisa_laci"), tutup.get("setoran")
            if sisa is None or setor is None:
                raise BotError("Untuk menutup laci sebutkan dua angka dengan jelas, misal: "
                               "<i>tutup laci, sisa di laci 200rb, setor 300rb</i>.")
            actions.append({"type": "tutup", "uang_fisik": int(sisa), "setoran": int(setor)})
        return actions, unknown

    # ---------- konfirmasi ----------
    @staticmethod
    def describe(a: dict) -> str:
        t = a["type"]
        if t == "buka":
            return f"Buka laci {a['lokasi']} hari ini dengan modal {rp(a['modal'])}"
        if t == "jual":
            return "Penjualan:\n" + "\n".join(
                f"  • {i['nama']} × {i['qty']} — {LABEL_BAYAR.get(i.get('metode') or 'tunai')}" for i in a["items"])
        if t == "void":
            return f"Batalkan (void) {a['ket']}"
        if t == "belanja":
            ket = f" ({a['keterangan']})" if a.get("keterangan") else ""
            return f"Belanja dari laci: {a['kategori'].replace('_', ' ')}{ket} {rp(a['nominal'])}"
        if t == "nontunai":
            return f"Nontunai {a['metode'].upper()}: {rp(a['nominal'])}"
        if t == "jne":
            return f"Uang JNE ({a['metode']}): {rp(a['nominal'])}"
        if t == "tutup":
            return (f"Tutup laci\n  • Uang sisa di laci: {rp(a['uang_fisik'])}\n"
                    f"  • Setoran ke pemilik: {rp(a['setoran'])}")
        return t

    def _propose(self, chat_id, user: User, actions: list[dict], unknown: list[str] | None = None):
        for a in actions:
            for key in ("modal", "nominal", "uang_fisik", "setoran"):
                v = a.get(key)
                if isinstance(v, (int, float)) and not 0 <= v <= MAX_RUPIAH:
                    raise BotError(f"Nominal {rp(int(v))} di luar batas (maks {rp(MAX_RUPIAH)}). Cek lagi angkanya.")
            for i in a.get("items") or []:
                if not 0 < i.get("qty", 0) <= 10000:
                    raise BotError(f"Jumlah {i.get('qty')} cup tidak wajar. Cek lagi angkanya.")
        p = TelegramPending(chat_id=str(chat_id), user_id=user.id, payload=json.dumps(actions))
        self.db.add(p)
        self.db.commit()
        text = "<b>Konfirmasi:</b>\n" + "\n".join(self.describe(a) for a in actions)
        if unknown:
            text += "\n\n<i>Tidak dikenali (tidak ikut disimpan):</i> " + ", ".join(unknown)
        self.client.send_message(chat_id, text, buttons=[[("✅ Simpan", f"ok:{p.id}"), ("❌ Batal", f"no:{p.id}")]])

    def _cancel_all(self, chat_id):
        for p in self.db.scalars(select(TelegramPending).where(
                TelegramPending.chat_id == str(chat_id), TelegramPending.status == "menunggu")):
            p.status = "batal"
        self.db.commit()
        self.client.send_message(chat_id, "Semua konfirmasi yang tertunda dibatalkan.")

    def _handle_callback(self, cq: dict) -> None:
        chat_id = cq["message"]["chat"]["id"]
        message_id = cq["message"]["message_id"]
        action, _, pid = (cq.get("data") or "").partition(":")
        p = self.db.get(TelegramPending, int(pid)) if pid.isdigit() else None
        user = self._user(chat_id)
        denied = self._allowed(user)
        if p is None or user is None or p.chat_id != str(chat_id) or p.user_id != user.id:
            self.client.answer_callback(cq["id"], "Konfirmasi tidak valid")
            return
        if denied:
            self.client.answer_callback(cq["id"], denied)
            return
        if p.status != "menunggu":
            self.client.answer_callback(cq["id"], "Sudah diproses")
            return
        created = p.created_at if p.created_at.tzinfo else p.created_at.replace(tzinfo=utcnow().tzinfo)
        if utcnow() - created > PENDING_TTL:
            p.status = "kedaluwarsa"
            self.db.commit()
            self.client.answer_callback(cq["id"], "Kedaluwarsa, kirim ulang")
            self.client.edit_message(chat_id, message_id, "⌛ Konfirmasi kedaluwarsa (lebih dari 15 menit). Kirim ulang.")
            return
        if action != "ok":
            p.status = "batal"
            self.db.commit()
            self.client.answer_callback(cq["id"], "Dibatalkan")
            self.client.edit_message(chat_id, message_id, "❌ Dibatalkan, tidak ada yang disimpan.")
            return
        p.status = "selesai"
        self.db.commit()
        results = [self._execute(user, a) for a in json.loads(p.payload)]
        self.client.answer_callback(cq["id"], "Disimpan")
        self.client.edit_message(chat_id, message_id, "\n".join(results))

    # ---------- eksekusi (memakai fungsi API yang sama dengan web) ----------
    def _execute(self, user: User, a: dict) -> str:
        db = self.db
        try:
            t = a["type"]
            if t == "buka":
                s = shifts_router.open_shift(db, user, ShiftOpen(lokasi=a["lokasi"], modal_awal=a["modal"]))
                return f"✅ Laci #{s.id} dibuka, modal {rp(s.modal_awal)}"
            shift = self._open_shift(user)
            if t == "jne" and a["metode"] == "qris":
                d = jne_router.create_deposit(db, user, DepositIn(metode="qris", nominal=a["nominal"]))
                return f"✅ Uang JNE QRIS {rp(d.nominal)} dicatat"
            if shift is None:
                return f"⚠️ {self.describe(a).splitlines()[0]}: gagal, belum ada laci buka"
            if t == "jual":
                body = SalesTallyIn(items=[SaleLine(menu_item_id=i["menu_item_id"], qty=i["qty"],
                                                    metode_bayar=i.get("metode") or "tunai") for i in a["items"]])
                rows = sales_router.add_sales(db, user, shift.id, body)
                return f"✅ {sum(r.qty for r in rows)} cup dicatat, total {rp(sum(r.subtotal for r in rows))}"
            if t == "void":
                fn = {"jual": sales_router.void_sale, "nontunai": sales_router.void_noncash,
                      "belanja": expenses_router.void_expense, "jne": jne_router.void_deposit}[a["jenis"]]
                fn(db, user, a["id"], VoidRequest(alasan=a["alasan"]))
                return f"✅ {a['ket']} di-void"
            if t == "nontunai":
                p = sales_router.add_noncash(db, user, shift.id, NoncashIn(metode=a["metode"], nominal=a["nominal"]))
                return f"✅ Nontunai {p.metode.value.upper()} {rp(p.nominal)} dicatat"
            if t == "belanja":
                e = expenses_router.create_expense(db, user, ExpenseIn(
                    kategori=a["kategori"], lini=Lini.fnb, nominal=a["nominal"], sumber_dana=SumberDana.laci,
                    shift_id=shift.id, keterangan=a.get("keterangan")))
                return f"✅ Belanja {e.kategori.value.replace('_', ' ')} {rp(e.nominal)} dicatat"
            if t == "jne":
                d = jne_router.create_deposit(db, user, DepositIn(metode="cash", nominal=a["nominal"], shift_id=shift.id))
                return f"✅ Uang JNE tunai {rp(d.nominal)} dicatat (komisi toko {rp(d.komisi)})"
            if t == "tutup":
                res = shifts_router.close_shift(db, user, shift.id, ShiftClose(
                    uang_fisik_akhir=a["uang_fisik"], setoran_tunai=a["setoran"]))
                r = res.ringkasan
                msg = (f"✅ Laci #{shift.id} ditutup\nPenjualan {rp(r.penjualan)} · Setoran {rp(r.setoran_tunai)}\n"
                       f"Laci seharusnya {rp(r.laci_seharusnya)} · Uang fisik {rp(r.uang_fisik_akhir)}\n"
                       f"Selisih: <b>{rp(r.selisih)}</b>")
                if r.perlu_alasan:
                    msg += "\nAda selisih. Mohon tulis alasannya di web (menu shift) atau ke admin."
                return msg
            return f"⚠️ Aksi {t} tidak dikenal"
        except HTTPException as e:
            db.rollback()
            return f"⚠️ {self.describe(a).splitlines()[0]}: {e.detail}"
        except ValidationError as e:
            db.rollback()
            return f"⚠️ {self.describe(a).splitlines()[0]}: data tidak valid ({e.error_count()} kesalahan)"
