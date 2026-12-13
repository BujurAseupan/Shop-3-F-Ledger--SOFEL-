"""Skema request/response (Pydantic). Semua nominal dalam rupiah, bilangan bulat."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.enums import (
    CupMovementJenis,
    DepositMetode,
    ExpenseKategori,
    Lini,
    Lokasi,
    MetodeBayar,
    NoncashMetode,
    RecordStatus,
    Role,
    ShiftStatus,
    SumberDana,
)

# Batas atas nominal satu transaksi: mencegah salah ketik (mis. nol kebanyakan) merusak laporan.
MAX_RUPIAH = 100_000_000
MAX_QTY_CUP = 100_000

Rupiah = Field(ge=0, le=MAX_RUPIAH, description="Nominal dalam rupiah (bilangan bulat, maks Rp100 juta)")
RupiahPos = Field(gt=0, le=MAX_RUPIAH, description="Nominal dalam rupiah, > 0 dan maks Rp100 juta")


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Auth & user ----------
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = Field(description="Detik sampai token kedaluwarsa")
    role: Role


class UserOut(ORM):
    id: int
    nama: str
    username: str
    role: Role
    telegram_chat_id: str | None
    aktif: bool
    created_at: datetime


class UserCreate(BaseModel):
    nama: str = Field(min_length=1, max_length=100)
    username: str = Field(min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_.]+$")
    password: str = Field(min_length=8, max_length=128)
    role: Role = Role.karyawan
    telegram_chat_id: str | None = None


class UserUpdate(BaseModel):
    nama: str | None = Field(default=None, min_length=1, max_length=100)
    username: str | None = Field(default=None, min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_.]+$")
    password: str | None = Field(default=None, min_length=8, max_length=128)
    role: Role | None = None
    telegram_chat_id: str | None = None
    aktif: bool | None = None


class PasswordChange(BaseModel):
    password_lama: str
    password_baru: str = Field(min_length=8, max_length=128)


# ---------- Settings ----------
class SettingItem(BaseModel):
    key: str
    value: str
    keterangan: str


class SettingUpdate(BaseModel):
    value: str


# ---------- Void ----------
class VoidRequest(BaseModel):
    alasan: str = Field(min_length=3, max_length=500, description="Alasan koreksi (wajib)")


class VoidFields(ORM):
    status: RecordStatus
    void_reason: str | None
    voided_by: int | None
    voided_at: datetime | None
    created_by: int
    created_at: datetime


# ---------- Menu & cup ----------
class CategoryIn(BaseModel):
    nama: str = Field(min_length=1, max_length=50)


class CategoryOut(ORM):
    id: int
    nama: str


class CupTypeIn(BaseModel):
    nama: str = Field(min_length=1, max_length=50)


class CupTypeOut(ORM):
    id: int
    nama: str


class MenuItemIn(BaseModel):
    category_id: int
    cup_type_id: int | None = Field(default=None, description="Jenis cup yang terpakai; kosong = tidak memotong stok")
    nama: str = Field(min_length=1, max_length=100)
    harga: int = RupiahPos
    hpp: int | None = Field(default=None, ge=0, le=MAX_RUPIAH,
                            description="HPP per cup (rupiah). Kosong = pakai hpp_persen × harga")
    aktif: bool = True


class MenuItemUpdate(BaseModel):
    category_id: int | None = None
    cup_type_id: int | None = None
    nama: str | None = Field(default=None, min_length=1, max_length=100)
    harga: int | None = Field(default=None, gt=0, le=MAX_RUPIAH)
    hpp: int | None = Field(default=None, ge=0, le=MAX_RUPIAH,
                            description="HPP per cup; kirim null untuk kembali ke hpp_persen")
    aktif: bool | None = None


class MenuItemOut(ORM):
    id: int
    category_id: int
    cup_type_id: int | None
    nama: str
    harga: int
    hpp: int | None = Field(default=None, description="HPP per cup (hanya terlihat oleh admin)")
    aktif: bool


class CupMovementIn(BaseModel):
    cup_type_id: int
    jenis: CupMovementJenis = Field(description="stok_awal / restok / koreksi ('terjual' otomatis dari penjualan)")
    qty: int = Field(ge=-MAX_QTY_CUP, le=MAX_QTY_CUP, description="Positif menambah stok, negatif mengurangi (koreksi)")
    tanggal: date | None = Field(default=None, description="Default hari ini")
    keterangan: str | None = None


class CupMovementOut(ORM):
    id: int
    cup_type_id: int
    tanggal: date
    jenis: CupMovementJenis
    qty: int
    sale_id: int | None
    keterangan: str | None
    created_by: int
    created_at: datetime


class CupStockOut(BaseModel):
    cup_type_id: int
    nama: str
    stok: int


# ---------- Shift ----------
class ShiftOpen(BaseModel):
    lokasi: Lokasi = Lokasi.toko
    modal_awal: int = Field(default=0, ge=0, le=MAX_RUPIAH, description="Uang kembalian di laci saat shift dibuka")


class ShiftClose(BaseModel):
    uang_fisik_akhir: int = Field(ge=0, le=MAX_RUPIAH, description="Uang fisik yang tersisa di laci SETELAH setoran diambil (hasil hitung karyawan)")
    setoran_tunai: int = Field(ge=0, le=MAX_RUPIAH, description="Uang tunai yang diserahkan ke pemilik (masuk kas utama)")
    alasan_selisih: str | None = Field(default=None, max_length=500,
                                       description="Isi bila uang fisik tidak sama dengan seharusnya")


class ShiftAlasan(BaseModel):
    alasan_selisih: str = Field(min_length=3, max_length=500)


class AktivitasKaryawan(BaseModel):
    user_id: int
    nama: str
    jumlah_input: int = Field(description="Jumlah baris aktif yang diinput orang ini")
    cup_terjual: int
    penjualan: int
    nontunai: int
    pengeluaran_laci: int
    jne_tunai: int


class ShiftReopen(BaseModel):
    alasan: str = Field(min_length=5, max_length=500, description="Kenapa shift dibuka ulang (tercatat di audit log)")


class ShiftOut(ORM):
    id: int
    user_id: int
    lokasi: Lokasi
    tanggal: date
    dibuka_at: datetime
    ditutup_at: datetime | None
    modal_awal: int
    uang_fisik_akhir: int | None
    setoran_tunai: int | None
    laci_seharusnya: int | None
    selisih: int | None
    alasan_selisih: str | None
    status: ShiftStatus


class ShiftSummary(BaseModel):
    shift_id: int
    status: ShiftStatus
    modal_awal: int
    penjualan: int = Field(description="Σ subtotal penjualan aktif")
    nontunai: int = Field(description="Σ pembayaran QRIS/GoFood/GrabFood aktif")
    penjualan_tunai: int = Field(description="penjualan − nontunai")
    jne_tunai: int = Field(description="Uang JNE tunai yang masuk laci di shift ini")
    pengeluaran_laci: int = Field(description="Σ pengeluaran dengan sumber_dana = laci")
    setoran_tunai: int | None
    laci_seharusnya: int | None = Field(description="Saat shift buka: posisi laci sebelum setoran (hanya admin). Saat tutup: nilai tersimpan.")
    uang_fisik_akhir: int | None
    selisih: int | None
    perlu_alasan: bool = Field(description="True bila ada selisih tetapi alasan belum diisi")


class ShiftCloseResult(BaseModel):
    shift: ShiftOut
    ringkasan: ShiftSummary


# ---------- Sales ----------
class SaleLine(BaseModel):
    menu_item_id: int
    qty: int = Field(gt=0, le=10000)
    metode_bayar: MetodeBayar | None = Field(default=None, description="Kosong = ikut metode_bayar tally")


class SalesTallyIn(BaseModel):
    items: list[SaleLine] = Field(min_length=1, description="Tally qty per menu untuk shift ini")
    metode_bayar: MetodeBayar = Field(default=MetodeBayar.tunai,
                                      description="Cara bayar: tunai (masuk laci) atau qris/gofood/grabfood")


class SaleOut(VoidFields):
    id: int
    shift_id: int
    menu_item_id: int
    qty: int
    harga_satuan: int
    hpp_satuan: int
    subtotal: int
    metode_bayar: MetodeBayar


# ---------- Noncash ----------
class NoncashIn(BaseModel):
    metode: NoncashMetode
    nominal: int = RupiahPos


class NoncashOut(VoidFields):
    id: int
    shift_id: int
    metode: NoncashMetode
    nominal: int


# ---------- Expenses ----------
class ExpenseIn(BaseModel):
    kategori: ExpenseKategori
    lini: Lini = Lini.fnb
    nominal: int = RupiahPos
    sumber_dana: SumberDana = Field(description="laci = uang laci shift (wajib shift_id); kas_utama = dibayar pemilik (admin)")
    shift_id: int | None = None
    tanggal: date | None = Field(default=None, description="Default: tanggal shift atau hari ini")
    keterangan: str | None = Field(default=None, max_length=500)


class ExpenseOut(VoidFields):
    id: int
    tanggal: date
    shift_id: int | None
    kategori: ExpenseKategori
    lini: Lini
    nominal: int
    keterangan: str | None
    sumber_dana: SumberDana


# ---------- JNE ----------
class DepositIn(BaseModel):
    metode: DepositMetode
    nominal: int = RupiahPos
    shift_id: int | None = Field(default=None, description="Wajib untuk metode cash (uang masuk laci)")
    tanggal: date | None = None


class DepositOut(VoidFields):
    id: int
    shift_id: int | None
    tanggal: date
    ekspedisi: str
    metode: DepositMetode
    nominal: int
    komisi_persen: int
    komisi: int


class RemittanceIn(BaseModel):
    nominal: int = RupiahPos
    tanggal: date | None = None
    bukti: str | None = Field(default=None, max_length=500, description="No. bukti / catatan transfer")


class RemittanceOut(VoidFields):
    id: int
    tanggal: date
    nominal: int
    bukti: str | None


class JneKewajiban(BaseModel):
    uang_masuk: int
    komisi_toko: int
    titipan_jne: int = Field(description="uang_masuk − komisi_toko")
    sudah_disetor: int
    sisa_kewajiban: int


# ---------- Audit ----------
class AuditOut(ORM):
    id: int
    waktu: datetime
    user_id: int | None
    sumber: str
    aksi: str
    tabel: str
    record_id: str | None
    data_lama: str | None
    data_baru: str | None
    prev_hash: str
    hash: str


class AuditVerify(BaseModel):
    valid: bool
    checked: int
    broken_at_id: int | None
    reason: str | None
