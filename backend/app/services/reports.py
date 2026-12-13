"""Laporan: harian/periode, per lini usaha, kas utama, kewajiban JNE.

Penjualan dikelompokkan menurut tanggal shift; pengeluaran dan uang JNE menurut
kolom tanggal masing-masing. Hanya baris berstatus aktif yang dihitung.
"""

from collections import defaultdict
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.enums import DepositMetode, ExpenseKategori, MetodeBayar, Lini, RecordStatus, ShiftStatus, SumberDana
from app.models import (
    ExpeditionDeposit,
    Expense,
    JneRemittance,
    MenuCategory,
    MenuItem,
    NoncashPayment,
    Sale,
    Shift,
    User,
)

AKTIF = RecordStatus.aktif

# Belanja bahan (bahan baku, es batu, galon) sudah terwakili HPP per cup, jadi tidak
# dikurangkan lagi dari laba FnB. Dicatat terpisah untuk arus kas.
KATEGORI_BAHAN = {ExpenseKategori.bahan_baku, ExpenseKategori.es_batu, ExpenseKategori.galon}


def hitung_laba_kotor(baris: list[tuple[int, int, int]]) -> int:
    """baris = [(harga_satuan, hpp_satuan, qty), ...] → Σ (harga − hpp) × qty."""
    return sum((harga - hpp) * qty for harga, hpp, qty in baris)


def _sum(db: Session, col, *where) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(col), 0)).where(*where)) or 0)


def jne_kewajiban(db: Session, sampai: date | None = None) -> dict:
    dw = [ExpeditionDeposit.status == AKTIF]
    rw = [JneRemittance.status == AKTIF]
    if sampai:
        dw.append(ExpeditionDeposit.tanggal <= sampai)
        rw.append(JneRemittance.tanggal <= sampai)
    masuk = _sum(db, ExpeditionDeposit.nominal, *dw)
    komisi = _sum(db, ExpeditionDeposit.komisi, *dw)
    disetor = _sum(db, JneRemittance.nominal, *rw)
    titipan = masuk - komisi
    return {"uang_masuk": masuk, "komisi_toko": komisi, "titipan_jne": titipan,
            "sudah_disetor": disetor, "sisa_kewajiban": titipan - disetor}


def aktivitas_karyawan(db: Session, shift_ids: list[int]) -> list[dict]:
    """Rekap input per orang (created_by) untuk sesi laci tertentu. Hanya baris aktif."""
    if not shift_ids:
        return []
    rows: dict[int, dict] = {}

    def acc(uid):
        return rows.setdefault(uid, {"user_id": uid, "jumlah_input": 0, "cup_terjual": 0, "penjualan": 0,
                                     "nontunai": 0, "pengeluaran_laci": 0, "jne_tunai": 0})

    for uid, qty, sub, metode in db.execute(
            select(Sale.created_by, Sale.qty, Sale.subtotal, Sale.metode_bayar).where(
                Sale.shift_id.in_(shift_ids), Sale.status == AKTIF)):
        r = acc(uid)
        r["jumlah_input"] += 1
        r["cup_terjual"] += qty
        r["penjualan"] += sub
        if metode != MetodeBayar.tunai:
            r["nontunai"] += sub
    for uid, nom in db.execute(select(NoncashPayment.created_by, NoncashPayment.nominal).where(
            NoncashPayment.shift_id.in_(shift_ids), NoncashPayment.status == AKTIF)):
        r = acc(uid)
        r["jumlah_input"] += 1
        r["nontunai"] += nom
    for uid, nom in db.execute(select(Expense.created_by, Expense.nominal).where(
            Expense.shift_id.in_(shift_ids), Expense.status == AKTIF, Expense.sumber_dana == SumberDana.laci)):
        r = acc(uid)
        r["jumlah_input"] += 1
        r["pengeluaran_laci"] += nom
    for uid, nom in db.execute(select(ExpeditionDeposit.created_by, ExpeditionDeposit.nominal).where(
            ExpeditionDeposit.shift_id.in_(shift_ids), ExpeditionDeposit.status == AKTIF,
            ExpeditionDeposit.metode == DepositMetode.cash)):
        r = acc(uid)
        r["jumlah_input"] += 1
        r["jne_tunai"] += nom
    names = dict(db.execute(select(User.id, User.nama).where(User.id.in_(rows.keys()))).all())
    return sorted(({**r, "nama": names.get(uid, "?")} for uid, r in rows.items()), key=lambda r: r["nama"])


def laporan_periode(db: Session, mulai: date, selesai: date, top_n: int = 10) -> dict:
    in_shift = [Shift.tanggal >= mulai, Shift.tanggal <= selesai]

    # --- Penjualan FnB ---
    sale_rows = db.execute(
        select(Shift.tanggal, Shift.lokasi, MenuCategory.nama, MenuItem.id, MenuItem.nama,
               Sale.qty, Sale.harga_satuan, Sale.hpp_satuan, Sale.subtotal, Sale.metode_bayar)
        .join(Shift, Sale.shift_id == Shift.id)
        .join(MenuItem, Sale.menu_item_id == MenuItem.id)
        .join(MenuCategory, MenuItem.category_id == MenuCategory.id)
        .where(Sale.status == AKTIF, *in_shift)
    ).all()

    penjualan = sum(r.subtotal for r in sale_rows)
    hpp = sum(r.hpp_satuan * r.qty for r in sale_rows)
    laba_kotor = hitung_laba_kotor([(r.harga_satuan, r.hpp_satuan, r.qty) for r in sale_rows])

    per_kategori: dict[str, dict] = defaultdict(lambda: {"cup": 0, "penjualan": 0})
    per_lokasi: dict[str, int] = defaultdict(int)
    per_menu: dict[int, dict] = {}
    per_hari: dict[date, dict] = defaultdict(lambda: {"penjualan": 0, "laba_kotor": 0, "cup": 0,
                                                      "nontunai": 0, "pengeluaran": 0})
    for r in sale_rows:
        per_kategori[r[2]]["cup"] += r.qty
        per_kategori[r[2]]["penjualan"] += r.subtotal
        per_lokasi[r.lokasi.value] += r.subtotal
        m = per_menu.setdefault(r[3], {"menu_item_id": r[3], "nama": r[4], "qty": 0, "penjualan": 0})
        m["qty"] += r.qty
        m["penjualan"] += r.subtotal
        h = per_hari[r.tanggal]
        h["penjualan"] += r.subtotal
        h["laba_kotor"] += (r.harga_satuan - r.hpp_satuan) * r.qty
        h["cup"] += r.qty

    # --- Nontunai ---
    nontunai_rows = db.execute(
        select(Shift.tanggal, NoncashPayment.metode, NoncashPayment.nominal)
        .join(Shift, NoncashPayment.shift_id == Shift.id)
        .where(NoncashPayment.status == AKTIF, *in_shift)
    ).all()
    nontunai_per_metode: dict[str, int] = defaultdict(int)
    penjualan_per_metode: dict[str, int] = defaultdict(int)
    for r in sale_rows:
        penjualan_per_metode[r.metode_bayar.value] += r.subtotal
        if r.metode_bayar != MetodeBayar.tunai:
            nontunai_per_metode[r.metode_bayar.value] += r.subtotal
            per_hari[r.tanggal]["nontunai"] += r.subtotal
    for tgl, metode, nominal in nontunai_rows:
        nontunai_per_metode[metode.value] += nominal
        per_hari[tgl]["nontunai"] += nominal
    nontunai = sum(nontunai_per_metode.values())

    # --- Pengeluaran ---
    exp_rows = db.execute(
        select(Expense.tanggal, Expense.kategori, Expense.lini, Expense.sumber_dana, Expense.nominal)
        .where(Expense.status == AKTIF, Expense.tanggal >= mulai, Expense.tanggal <= selesai)
    ).all()
    exp_kategori: dict[str, int] = defaultdict(int)
    exp_lini: dict[str, int] = defaultdict(int)
    exp_sumber: dict[str, int] = defaultdict(int)
    biaya_lini: dict[str, int] = defaultdict(int)  # pengeluaran yang mengurangi laba
    belanja_bahan = 0
    for tgl, kat, lini, sumber, nominal in exp_rows:
        exp_kategori[kat.value] += nominal
        exp_lini[lini.value] += nominal
        if kat in KATEGORI_BAHAN:
            belanja_bahan += nominal
        else:
            biaya_lini[lini.value] += nominal
        exp_sumber[sumber.value] += nominal
        per_hari[tgl]["pengeluaran"] += nominal
    total_pengeluaran = sum(exp_kategori.values())

    # --- Ekspedisi JNE ---
    dep_w = [ExpeditionDeposit.status == AKTIF, ExpeditionDeposit.tanggal >= mulai,
             ExpeditionDeposit.tanggal <= selesai]
    jne_masuk = _sum(db, ExpeditionDeposit.nominal, *dep_w)
    jne_cash = _sum(db, ExpeditionDeposit.nominal, *dep_w, ExpeditionDeposit.metode == DepositMetode.cash)
    jne_komisi = _sum(db, ExpeditionDeposit.komisi, *dep_w)
    jne_disetor = _sum(db, JneRemittance.nominal, JneRemittance.status == AKTIF,
                       JneRemittance.tanggal >= mulai, JneRemittance.tanggal <= selesai)

    # --- Shift & selisih laci ---
    shift_rows = db.execute(
        select(Shift, User.nama).join(User, Shift.user_id == User.id)
        .where(*in_shift).order_by(Shift.tanggal, Shift.id)
    ).all()
    shifts = [{
        "id": s.id, "tanggal": s.tanggal, "lokasi": s.lokasi.value, "karyawan": nama,
        "status": s.status.value, "setoran_tunai": s.setoran_tunai, "selisih": s.selisih,
        "alasan_selisih": s.alasan_selisih,
    } for s, nama in shift_rows]
    total_selisih = sum(s.selisih or 0 for s, _ in shift_rows if s.status == ShiftStatus.tutup)
    total_setoran = sum(s.setoran_tunai or 0 for s, _ in shift_rows if s.status == ShiftStatus.tutup)

    # --- Per lini usaha ---
    fnb_keluar = biaya_lini.get(Lini.fnb.value, 0)
    eks_keluar = biaya_lini.get(Lini.ekspedisi.value, 0)
    umum_keluar = biaya_lini.get(Lini.umum.value, 0)
    fnb_laba = laba_kotor - fnb_keluar
    eks_laba = jne_komisi - eks_keluar

    top = sorted(per_menu.values(), key=lambda m: (-m["qty"], m["nama"]))[:top_n]

    return {
        "mulai": mulai,
        "selesai": selesai,
        "fnb": {
            "penjualan": penjualan,
            "hpp": hpp,
            "laba_kotor": laba_kotor,
            "cup_terjual": sum(c["cup"] for c in per_kategori.values()),
            "per_kategori": [{"kategori": k, **v} for k, v in sorted(per_kategori.items())],
            "per_lokasi": dict(per_lokasi),
            "nontunai": nontunai,
            "nontunai_per_metode": dict(nontunai_per_metode),
            "penjualan_per_metode": dict(penjualan_per_metode),
            "penjualan_tunai": penjualan - nontunai,
            "menu_terlaris": top,
        },
        "ekspedisi": {
            "uang_masuk": jne_masuk,
            "uang_masuk_tunai": jne_cash,
            "uang_masuk_qris": jne_masuk - jne_cash,
            "komisi_toko": jne_komisi,
            "titipan_jne": jne_masuk - jne_komisi,
            "disetor_ke_jne": jne_disetor,
        },
        "pengeluaran": {
            "total": total_pengeluaran,
            "per_kategori": dict(exp_kategori),
            "per_lini": dict(exp_lini),
            "per_sumber_dana": dict(exp_sumber),
            "belanja_bahan": belanja_bahan,
            "biaya_operasional": total_pengeluaran - belanja_bahan,
        },
        "laba_per_lini": {
            # laba_kotor = penjualan − HPP; pengeluaran = biaya operasional FnB (tanpa belanja bahan)
            "fnb": {"laba_kotor": laba_kotor, "pengeluaran": fnb_keluar, "laba": fnb_laba},
            "ekspedisi": {"komisi": jne_komisi, "pengeluaran": eks_keluar, "laba": eks_laba},
            "umum": {"pengeluaran": umum_keluar},
            "laba_bersih": fnb_laba + eks_laba - umum_keluar,
        },
        "kas": {
            "total_setoran_tunai": total_setoran,
            "total_selisih_laci": total_selisih,
            "jumlah_shift": len(shifts),
            "shift_belum_ditutup": sum(1 for s in shifts if s["status"] == ShiftStatus.buka.value),
        },
        "per_hari": [{"tanggal": d, **v} for d, v in sorted(per_hari.items())],
        "aktivitas_karyawan": aktivitas_karyawan(db, [s["id"] for s in shifts]),
        "shifts": shifts,
    }


def laporan_kas_utama(db: Session, mulai: date | None = None, selesai: date | None = None) -> dict:
    """Perkiraan arus kas yang dipegang pemilik.

    Masuk : setoran tunai shift + pembayaran nontunai FnB + uang JNE via QRIS
    Keluar: pengeluaran sumber kas_utama + setoran titipan ke JNE
    (uang JNE tunai sudah ikut di setoran tunai karena masuk laci yang sama)
    """
    def rng(col):
        w = []
        if mulai:
            w.append(col >= mulai)
        if selesai:
            w.append(col <= selesai)
        return w

    setoran = _sum(db, Shift.setoran_tunai, Shift.status == ShiftStatus.tutup, *rng(Shift.tanggal))
    nontunai = int(db.scalar(
        select(func.coalesce(func.sum(NoncashPayment.nominal), 0))
        .join(Shift, NoncashPayment.shift_id == Shift.id)
        .where(NoncashPayment.status == AKTIF, *rng(Shift.tanggal))
    ) or 0) + int(db.scalar(
        select(func.coalesce(func.sum(Sale.subtotal), 0))
        .join(Shift, Sale.shift_id == Shift.id)
        .where(Sale.status == AKTIF, Sale.metode_bayar != MetodeBayar.tunai, *rng(Shift.tanggal))
    ) or 0)
    jne_qris = _sum(db, ExpeditionDeposit.nominal, ExpeditionDeposit.status == AKTIF,
                    ExpeditionDeposit.metode == DepositMetode.qris, *rng(ExpeditionDeposit.tanggal))
    keluar_exp = _sum(db, Expense.nominal, Expense.status == AKTIF,
                      Expense.sumber_dana == SumberDana.kas_utama, *rng(Expense.tanggal))
    keluar_jne = _sum(db, JneRemittance.nominal, JneRemittance.status == AKTIF, *rng(JneRemittance.tanggal))
    masuk = setoran + nontunai + jne_qris
    keluar = keluar_exp + keluar_jne
    return {
        "mulai": mulai, "selesai": selesai,
        "masuk": {"setoran_tunai_shift": setoran, "nontunai_fnb": nontunai, "jne_qris": jne_qris, "total": masuk},
        "keluar": {"pengeluaran_kas_utama": keluar_exp, "setoran_ke_jne": keluar_jne, "total": keluar},
        "saldo": masuk - keluar,
    }
