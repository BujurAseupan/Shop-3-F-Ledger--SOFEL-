"""Impor HPP per menu dari CSV lokal (data rahasia mitra, TIDAK disimpan di repo).

    python scripts/impor_hpp.py "D:\\path\\hpp_per_menu.csv"            # pratinjau
    python scripts/impor_hpp.py "D:\\path\\hpp_per_menu.csv" --simpan   # tulis ke database

Format CSV (pemisah ; atau ,): kolom `nama_menu_sistem` dan `hpp_per_cup`. Bila ada kolom
`sumber_hpp`, hanya baris bernilai `mitra` yang diimpor; menu lain tetap memakai hpp_persen.
Setiap perubahan tercatat di audit log atas nama admin.
"""

import argparse
import csv
import sys
from pathlib import Path

from sqlalchemy import func, select

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import audit  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.enums import Role  # noqa: E402
from app.models import MenuItem, User  # noqa: E402
from app.schemas import MAX_RUPIAH  # noqa: E402


def baca_csv(path: Path) -> list[dict]:
    teks = path.read_text(encoding="utf-8-sig")
    dialek = csv.Sniffer().sniff(teks.splitlines()[0], delimiters=";,")
    return list(csv.DictReader(teks.splitlines(), dialect=dialek))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("csv", type=Path)
    ap.add_argument("--simpan", action="store_true", help="tulis ke database (tanpa ini hanya pratinjau)")
    ap.add_argument("--admin", default="admin", help="username admin pencatat audit log")
    args = ap.parse_args(argv)

    rows = baca_csv(args.csv)
    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.username == args.admin, User.role == Role.admin))
        if admin is None:
            print(f"Admin '{args.admin}' tidak ditemukan")
            return 1
        diubah = dilewati = 0
        for r in rows:
            nama = (r.get("nama_menu_sistem") or "").strip()
            if not nama or ("sumber_hpp" in r and (r["sumber_hpp"] or "").strip() != "mitra"):
                dilewati += 1
                continue
            item = db.scalar(select(MenuItem).where(func.lower(MenuItem.nama) == nama.lower()))
            if item is None:
                print(f"  ! menu '{nama}' tidak ada di sistem, dilewati")
                dilewati += 1
                continue
            hpp = int(float(r["hpp_per_cup"]))
            if not 0 <= hpp <= MAX_RUPIAH:
                print(f"  ! HPP '{nama}' tidak wajar ({hpp}), dilewati")
                dilewati += 1
                continue
            if item.hpp == hpp:
                continue
            print(f"  {item.nama:<28} {item.hpp if item.hpp is not None else '(40%)':>8} -> {hpp:>6}"
                  f"  ({hpp * 100 / item.harga:.0f}% dari Rp{item.harga:,})")
            if args.simpan:
                lama = audit.snapshot(item)
                item.hpp = hpp
                db.flush()
                audit.record(db, user_id=admin.id, aksi="impor_hpp", tabel="menu_items", record_id=item.id,
                             data_lama=lama, data_baru=audit.snapshot(item))
            diubah += 1
        if args.simpan:
            db.commit()
        status = "disimpan" if args.simpan else "pratinjau, tambahkan --simpan untuk menulis"
        print(f"{diubah} menu diubah, {dilewati} baris dilewati ({status}). Menu lain tetap memakai hpp_persen.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
