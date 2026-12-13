"""Kosongkan data uji sebelum demo atau sebelum dipakai sungguhan.

    python -m app.reset            # hapus data transaksi; akun, menu, HPP, setting tetap
    python -m app.reset --all      # kosongkan semua tabel lalu seed ulang (menu default + admin)

Yang dihapus pada mode biasa: laci/shift, penjualan, nontunai, pengeluaran, uang dan setoran JNE,
mutasi stok cup (stok jadi 0, isi lagi stok awal lewat menu Stok Cup), audit log, dan konfirmasi
Telegram yang tertunda. Setelah reset, audit log dimulai lagi dengan satu entri `reset_data`.

Selalu meminta konfirmasi dengan mengetik HAPUS (atau `--konfirmasi HAPUS` untuk skrip).
Menolak jalan bila SOFEL_ENV bukan "dev", kecuali diberi `--izinkan-produksi`.
"""

import argparse
import sys

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app import audit
from app.config import get_settings
from app.database import SessionLocal
from app.models import (
    AuditLog,
    CupStockMovement,
    CupType,
    ExpeditionDeposit,
    Expense,
    JneRemittance,
    MenuCategory,
    MenuItem,
    NoncashPayment,
    Sale,
    Setting,
    Shift,
    TelegramPending,
    User,
)

KATA_KUNCI = "HAPUS"

# Urutan aman terhadap foreign key: anak dulu, induk belakangan.
TRANSAKSI = [TelegramPending, AuditLog, CupStockMovement, Sale, NoncashPayment, Expense,
             ExpeditionDeposit, JneRemittance, Shift]
MASTER = [MenuItem, MenuCategory, CupType, Setting, User]


def hitung(db: Session, models) -> dict[str, int]:
    return {m.__tablename__: db.scalar(select(func.count()).select_from(m)) or 0 for m in models}


def reset(db: Session, semua: bool = False) -> dict[str, int]:
    """Hapus data, kembalikan jumlah baris yang dihapus per tabel. Commit di dalam."""
    models = TRANSAKSI + (MASTER if semua else [])
    jumlah = hitung(db, models)
    for m in models:
        db.execute(delete(m))
    db.flush()
    if not semua:
        audit.record(db, user_id=None, aksi="reset_data", tabel="*",
                     data_baru={"dihapus": jumlah})
    db.commit()
    return jumlah


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Kosongkan data uji SOFEL")
    ap.add_argument("--all", action="store_true", help="kosongkan semua tabel lalu seed ulang")
    ap.add_argument("--konfirmasi", help=f"isi {KATA_KUNCI} untuk melewati pertanyaan")
    ap.add_argument("--izinkan-produksi", action="store_true", help="izinkan bila SOFEL_ENV bukan dev")
    args = ap.parse_args(argv)

    s = get_settings()
    if s.env != "dev" and not args.izinkan_produksi:
        print(f"Ditolak: SOFEL_ENV={s.env}. Tambahkan --izinkan-produksi bila benar-benar yakin.")
        return 2

    with SessionLocal() as db:
        models = TRANSAKSI + (MASTER if args.all else [])
        isi = hitung(db, models)
        print("Mode:", "SEMUA tabel lalu seed ulang" if args.all else "data transaksi saja "
              "(akun, menu, HPP, setting tetap)")
        for t, n in isi.items():
            print(f"  {t:22} {n:>7} baris")
        kunci = args.konfirmasi if args.konfirmasi is not None else input(
            f"Data di atas akan DIHAPUS PERMANEN. Ketik {KATA_KUNCI} untuk lanjut: ").strip()
        if kunci != KATA_KUNCI:
            print("Dibatalkan, tidak ada yang dihapus.")
            return 1
        reset(db, semua=args.all)
        print("Selesai dihapus.")
        if args.all:
            from app.seed import seed
            log = seed(db, s.admin_username, s.admin_password)
            print(f"Seed ulang: {len(log)} item (menu default + akun admin).")
        else:
            print("Ingat isi lagi stok awal cup lewat menu Stok Cup (admin).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
