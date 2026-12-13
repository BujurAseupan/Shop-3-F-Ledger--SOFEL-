from enum import StrEnum


class Role(StrEnum):
    admin = "admin"
    karyawan = "karyawan"


class Lokasi(StrEnum):
    toko = "toko"
    cfd = "cfd"


class ShiftStatus(StrEnum):
    buka = "buka"
    tutup = "tutup"


class RecordStatus(StrEnum):
    aktif = "aktif"
    void = "void"


class NoncashMetode(StrEnum):
    qris = "qris"
    gofood = "gofood"
    grabfood = "grabfood"


class MetodeBayar(StrEnum):
    """Cara bayar per baris penjualan. Selain tunai, uangnya tidak masuk laci."""
    tunai = "tunai"
    qris = "qris"
    gofood = "gofood"
    grabfood = "grabfood"


class ExpenseKategori(StrEnum):
    es_batu = "es_batu"
    galon = "galon"
    bahan_baku = "bahan_baku"
    operasional = "operasional"
    gaji = "gaji"
    tak_terduga = "tak_terduga"


class Lini(StrEnum):
    fnb = "fnb"
    ekspedisi = "ekspedisi"
    umum = "umum"


class SumberDana(StrEnum):
    laci = "laci"
    kas_utama = "kas_utama"


class DepositMetode(StrEnum):
    cash = "cash"
    qris = "qris"


class CupMovementJenis(StrEnum):
    stok_awal = "stok_awal"
    restok = "restok"
    terjual = "terjual"
    koreksi = "koreksi"


class AuditSumber(StrEnum):
    web = "web"
    telegram = "telegram"
