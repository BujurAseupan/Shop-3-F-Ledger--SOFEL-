"""Skema database SOFEL (13 tabel), mengikuti bagian 8 dokumen kebutuhan.

Aturan: tabel transaksi (sales, noncash_payments, expenses, expedition_deposits,
jne_remittances, cup_stock_movements) tidak pernah di-UPDATE isi angkanya atau
di-DELETE. Koreksi = status 'void' + alasan. Semua nominal dalam rupiah (int).
"""

from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.enums import (
    AuditSumber,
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
from app.timeutil import utcnow

Money = BigInteger


def enum_col(enum_cls, name: str):
    # native_enum=False -> VARCHAR + CHECK, sama di SQLite dan Postgres
    return SAEnum(enum_cls, name=name, native_enum=False, length=20, validate_strings=True,
                  values_callable=lambda e: [m.value for m in e])


class VoidableMixin:
    """Kolom bersama untuk baris transaksi yang dikoreksi lewat void."""

    status: Mapped[RecordStatus] = mapped_column(
        enum_col(RecordStatus, "record_status"), default=RecordStatus.aktif, nullable=False
    )
    void_reason: Mapped[str | None] = mapped_column(Text)
    voided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nama: Mapped[str] = mapped_column(String(100), nullable=False)
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[Role] = mapped_column(enum_col(Role, "role"), nullable=False)
    telegram_chat_id: Mapped[str | None] = mapped_column(String(50), unique=True)
    aktif: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    # Diisi saat admin "menghapus" akun yang sudah punya riwayat: akun disembunyikan dan tidak bisa
    # login, tetapi barisnya tetap ada supaya transaksi dan audit log lama tetap menunjuk ke sini.
    dihapus_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Setting(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str] = mapped_column(String(200), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class CupType(Base):
    __tablename__ = "cup_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nama: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)


class MenuCategory(Base):
    __tablename__ = "menu_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nama: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)


class MenuItem(Base):
    __tablename__ = "menu_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("menu_categories.id"), nullable=False)
    cup_type_id: Mapped[int | None] = mapped_column(ForeignKey("cup_types.id"))
    nama: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    harga: Mapped[int] = mapped_column(Money, nullable=False)
    # HPP per cup dari data resep; NULL = pakai setting hpp_persen × harga
    hpp: Mapped[int | None] = mapped_column(Money)
    aktif: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    category: Mapped[MenuCategory] = relationship()
    cup_type: Mapped[CupType | None] = relationship()


class Shift(Base):
    __tablename__ = "shifts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    lokasi: Mapped[Lokasi] = mapped_column(enum_col(Lokasi, "lokasi"), nullable=False)
    tanggal: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    dibuka_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    ditutup_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    modal_awal: Mapped[int] = mapped_column(Money, nullable=False, default=0)
    uang_fisik_akhir: Mapped[int | None] = mapped_column(Money)
    setoran_tunai: Mapped[int | None] = mapped_column(Money)
    laci_seharusnya: Mapped[int | None] = mapped_column(Money)
    selisih: Mapped[int | None] = mapped_column(Money)
    alasan_selisih: Mapped[str | None] = mapped_column(Text)
    status: Mapped[ShiftStatus] = mapped_column(
        enum_col(ShiftStatus, "shift_status"), default=ShiftStatus.buka, nullable=False
    )

    user: Mapped[User] = relationship()


class Sale(VoidableMixin, Base):
    """Tally qty per menu per shift. Harga & HPP disimpan sebagai snapshot."""

    __tablename__ = "sales"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    shift_id: Mapped[int] = mapped_column(ForeignKey("shifts.id"), nullable=False, index=True)
    menu_item_id: Mapped[int] = mapped_column(ForeignKey("menu_items.id"), nullable=False)
    qty: Mapped[int] = mapped_column(Integer, nullable=False)
    harga_satuan: Mapped[int] = mapped_column(Money, nullable=False)
    hpp_satuan: Mapped[int] = mapped_column(Money, nullable=False)
    subtotal: Mapped[int] = mapped_column(Money, nullable=False)
    metode_bayar: Mapped[MetodeBayar] = mapped_column(
        enum_col(MetodeBayar, "metode_bayar"), default=MetodeBayar.tunai,
        server_default=MetodeBayar.tunai.value, nullable=False)

    menu_item: Mapped[MenuItem] = relationship()


class NoncashPayment(VoidableMixin, Base):
    __tablename__ = "noncash_payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    shift_id: Mapped[int] = mapped_column(ForeignKey("shifts.id"), nullable=False, index=True)
    metode: Mapped[NoncashMetode] = mapped_column(enum_col(NoncashMetode, "noncash_metode"), nullable=False)
    nominal: Mapped[int] = mapped_column(Money, nullable=False)


class Expense(VoidableMixin, Base):
    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tanggal: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    shift_id: Mapped[int | None] = mapped_column(ForeignKey("shifts.id"), index=True)
    kategori: Mapped[ExpenseKategori] = mapped_column(enum_col(ExpenseKategori, "expense_kategori"), nullable=False)
    lini: Mapped[Lini] = mapped_column(enum_col(Lini, "lini"), nullable=False)
    nominal: Mapped[int] = mapped_column(Money, nullable=False)
    keterangan: Mapped[str | None] = mapped_column(Text)
    sumber_dana: Mapped[SumberDana] = mapped_column(enum_col(SumberDana, "sumber_dana"), nullable=False)


class ExpeditionDeposit(VoidableMixin, Base):
    """Uang ekspedisi (JNE) yang diterima toko. 20% komisi toko, sisanya titipan JNE."""

    __tablename__ = "expedition_deposits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    shift_id: Mapped[int | None] = mapped_column(ForeignKey("shifts.id"), index=True)
    tanggal: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    ekspedisi: Mapped[str] = mapped_column(String(30), nullable=False, default="JNE")
    metode: Mapped[DepositMetode] = mapped_column(enum_col(DepositMetode, "deposit_metode"), nullable=False)
    nominal: Mapped[int] = mapped_column(Money, nullable=False)
    komisi_persen: Mapped[int] = mapped_column(Integer, nullable=False)
    komisi: Mapped[int] = mapped_column(Money, nullable=False)


class JneRemittance(VoidableMixin, Base):
    """Setoran titipan (80%) dari toko ke JNE."""

    __tablename__ = "jne_remittances"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tanggal: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    nominal: Mapped[int] = mapped_column(Money, nullable=False)
    bukti: Mapped[str | None] = mapped_column(Text)


class CupStockMovement(Base):
    """Mutasi stok cup. Stok = jumlah qty per cup_type. 'terjual' dibuat otomatis dari sales."""

    __tablename__ = "cup_stock_movements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    cup_type_id: Mapped[int] = mapped_column(ForeignKey("cup_types.id"), nullable=False, index=True)
    tanggal: Mapped[date] = mapped_column(Date, nullable=False)
    jenis: Mapped[CupMovementJenis] = mapped_column(enum_col(CupMovementJenis, "cup_movement_jenis"), nullable=False)
    qty: Mapped[int] = mapped_column(Integer, nullable=False)
    sale_id: Mapped[int | None] = mapped_column(ForeignKey("sales.id"))
    keterangan: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    """Append-only. hash = SHA-256(prev_hash + isi baris), jadi edit diam-diam memutus rantai."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    waktu: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    sumber: Mapped[AuditSumber] = mapped_column(enum_col(AuditSumber, "audit_sumber"), nullable=False)
    aksi: Mapped[str] = mapped_column(String(30), nullable=False)
    tabel: Mapped[str] = mapped_column(String(50), nullable=False)
    record_id: Mapped[str | None] = mapped_column(String(50))
    data_lama: Mapped[str | None] = mapped_column(Text)
    data_baru: Mapped[str | None] = mapped_column(Text)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)


class TelegramPending(Base):
    """Aksi dari bot Telegram yang menunggu konfirmasi tombol Ya/Batal."""

    __tablename__ = "telegram_pending"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    chat_id: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    payload: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="menunggu")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
