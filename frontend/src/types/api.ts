// Sumber kebenaran: backend/app/enums.py, backend/app/schemas.py, backend/app/services/reports.py

export type Role = "admin" | "karyawan";
export type Lokasi = "toko" | "cfd";
export type ShiftStatus = "buka" | "tutup";
export type RecordStatus = "aktif" | "void";
export type NoncashMetode = "qris" | "gofood" | "grabfood";
export type ExpenseKategori =
  | "es_batu"
  | "galon"
  | "bahan_baku"
  | "operasional"
  | "gaji"
  | "tak_terduga";
export type Lini = "fnb" | "ekspedisi" | "umum";
export type SumberDana = "laci" | "kas_utama";
export type DepositMetode = "cash" | "qris";
export type CupMovementJenis = "stok_awal" | "restok" | "terjual" | "koreksi";
export type AuditSumber = "web" | "telegram";

export const LOKASI_LABELS: Record<Lokasi, string> = {
  toko: "Toko",
  cfd: "CFD",
};

export const SHIFT_STATUS_LABELS: Record<ShiftStatus, string> = {
  buka: "Buka",
  tutup: "Tutup",
};

export const RECORD_STATUS_LABELS: Record<RecordStatus, string> = {
  aktif: "Aktif",
  void: "Void",
};

/** Cara bayar per penjualan. Selain tunai, uangnya tidak masuk laci. */
export type MetodeBayar = "tunai" | NoncashMetode;

export const METODE_BAYAR_LABELS: Record<MetodeBayar, string> = {
  tunai: "Tunai",
  qris: "QRIS",
  gofood: "GoFood",
  grabfood: "GrabFood",
};

export const NONCASH_METODE_LABELS: Record<NoncashMetode, string> = {
  qris: "QRIS",
  gofood: "GoFood",
  grabfood: "GrabFood",
};

export const EXPENSE_KATEGORI_LABELS: Record<ExpenseKategori, string> = {
  es_batu: "Es Batu",
  galon: "Galon",
  bahan_baku: "Bahan Baku",
  operasional: "Operasional",
  gaji: "Gaji",
  tak_terduga: "Tak Terduga",
};

export const KARYAWAN_EXPENSE_KATEGORI: ExpenseKategori[] = [
  "es_batu",
  "galon",
  "bahan_baku",
  "operasional",
  "tak_terduga",
];

export const ALL_EXPENSE_KATEGORI: ExpenseKategori[] = [
  "es_batu",
  "galon",
  "bahan_baku",
  "operasional",
  "gaji",
  "tak_terduga",
];

export const LINI_LABELS: Record<Lini, string> = {
  fnb: "FnB Minuman",
  ekspedisi: "Ekspedisi JNE",
  umum: "Umum",
};

export const SUMBER_DANA_LABELS: Record<SumberDana, string> = {
  laci: "Laci Shift",
  kas_utama: "Kas Utama",
};

export const DEPOSIT_METODE_LABELS: Record<DepositMetode, string> = {
  cash: "Tunai (Masuk Laci)",
  qris: "QRIS",
};

export const CUP_MOVEMENT_LABELS: Record<CupMovementJenis, string> = {
  stok_awal: "Stok Awal",
  restok: "Restok",
  terjual: "Terjual",
  koreksi: "Koreksi",
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  karyawan: "Karyawan",
};

// ---------- Auth & User ----------
export interface Token {
  access_token: string;
  token_type: string;
  expires_in: number;
  role: Role;
}

export interface UserOut {
  id: number;
  nama: string;
  username: string;
  role: Role;
  telegram_chat_id: string | null;
  aktif: boolean;
  created_at: string;
}

export interface UserCreate {
  nama: string;
  username: string;
  password: string;
  role: Role;
  telegram_chat_id?: string | null;
}

export interface UserUpdate {
  nama?: string;
  username?: string;
  password?: string;
  role?: Role;
  telegram_chat_id?: string | null;
  aktif?: boolean;
}

export interface PasswordChange {
  password_lama: string;
  password_baru: string;
}

// ---------- Settings ----------
export interface SettingItem {
  key: string;
  value: string;
  keterangan: string;
}

export interface SettingUpdate {
  value: string;
}

// ---------- Void ----------
export interface VoidRequest {
  alasan: string;
}

export interface VoidFields {
  status: RecordStatus;
  void_reason: string | null;
  voided_by: number | null;
  voided_at: string | null;
  created_by: number;
  created_at: string;
}

// ---------- Menu & Cup ----------
export interface CategoryIn {
  nama: string;
}

export interface CategoryOut {
  id: number;
  nama: string;
}

export interface CupTypeIn {
  nama: string;
}

export interface CupTypeOut {
  id: number;
  nama: string;
}

export interface MenuItemIn {
  category_id: number;
  cup_type_id?: number | null;
  nama: string;
  harga: number;
  hpp?: number | null;
  aktif?: boolean;
}

export interface MenuItemUpdate {
  category_id?: number;
  cup_type_id?: number | null;
  nama?: string;
  harga?: number;
  /** HPP per cup; null = pakai hpp_persen dari pengaturan */
  hpp?: number | null;
  aktif?: boolean;
}

export interface MenuItemOut {
  id: number;
  category_id: number;
  cup_type_id: number | null;
  nama: string;
  harga: number;
  /** Hanya terisi untuk admin; null = pakai hpp_persen */
  hpp: number | null;
  aktif: boolean;
}

/** Rekap input per karyawan pada sesi laci bersama */
export interface AktivitasKaryawan {
  user_id: number;
  nama: string;
  jumlah_input: number;
  cup_terjual: number;
  penjualan: number;
  nontunai: number;
  pengeluaran_laci: number;
  jne_tunai: number;
}

export interface ShiftReopen {
  alasan: string;
}

export interface CupMovementIn {
  cup_type_id: number;
  jenis: CupMovementJenis;
  qty: number;
  tanggal?: string | null;
  keterangan?: string | null;
}

export interface CupMovementOut {
  id: number;
  cup_type_id: number;
  tanggal: string;
  jenis: CupMovementJenis;
  qty: number;
  sale_id: number | null;
  keterangan: string | null;
  created_by: number;
  created_at: string;
}

export interface CupStockOut {
  cup_type_id: number;
  nama: string;
  stok: number;
}

// ---------- Shift ----------
export interface ShiftOpen {
  lokasi: Lokasi;
  modal_awal: number;
}

export interface ShiftClose {
  uang_fisik_akhir: number;
  setoran_tunai: number;
  alasan_selisih?: string | null;
}

export interface ShiftAlasan {
  alasan_selisih: string;
}

export interface ShiftOut {
  id: number;
  user_id: number;
  lokasi: Lokasi;
  tanggal: string;
  dibuka_at: string;
  ditutup_at: string | null;
  modal_awal: number;
  uang_fisik_akhir: number | null;
  setoran_tunai: number | null;
  laci_seharusnya: number | null;
  selisih: number | null;
  alasan_selisih: string | null;
  status: ShiftStatus;
}

export interface ShiftSummary {
  shift_id: number;
  status: ShiftStatus;
  modal_awal: number;
  penjualan: number;
  nontunai: number;
  penjualan_tunai: number;
  jne_tunai: number;
  pengeluaran_laci: number;
  setoran_tunai: number | null;
  laci_seharusnya: number | null;
  uang_fisik_akhir: number | null;
  selisih: number | null;
  perlu_alasan: boolean;
}

export interface ShiftCloseResult {
  shift: ShiftOut;
  ringkasan: ShiftSummary;
}

// ---------- Sales ----------
export interface SaleLine {
  menu_item_id: number;
  qty: number;
  metode_bayar?: MetodeBayar | null;
}

export interface SalesTallyIn {
  items: SaleLine[];
  /** Default tunai */
  metode_bayar?: MetodeBayar;
}

export interface SaleOut extends VoidFields {
  id: number;
  shift_id: number;
  menu_item_id: number;
  qty: number;
  harga_satuan: number;
  hpp_satuan: number;
  subtotal: number;
  metode_bayar: MetodeBayar;
}

// ---------- Noncash ----------
export interface NoncashIn {
  metode: NoncashMetode;
  nominal: number;
}

export interface NoncashOut extends VoidFields {
  id: number;
  shift_id: number;
  metode: NoncashMetode;
  nominal: number;
}

// ---------- Expenses ----------
export interface ExpenseIn {
  kategori: ExpenseKategori;
  lini: Lini;
  nominal: number;
  sumber_dana: SumberDana;
  shift_id?: number | null;
  tanggal?: string | null;
  keterangan?: string | null;
}

export interface ExpenseOut extends VoidFields {
  id: number;
  tanggal: string;
  shift_id: number | null;
  kategori: ExpenseKategori;
  lini: Lini;
  nominal: number;
  keterangan: string | null;
  sumber_dana: SumberDana;
}

// ---------- JNE ----------
export interface DepositIn {
  metode: DepositMetode;
  nominal: number;
  shift_id?: number | null;
  tanggal?: string | null;
}

export interface DepositOut extends VoidFields {
  id: number;
  shift_id: number | null;
  tanggal: string;
  ekspedisi: string;
  metode: DepositMetode;
  nominal: number;
  komisi_persen: number;
  komisi: number;
}

export interface RemittanceIn {
  nominal: number;
  tanggal?: string | null;
  bukti?: string | null;
}

export interface RemittanceOut extends VoidFields {
  id: number;
  tanggal: string;
  nominal: number;
  bukti: string | null;
}

export interface JneKewajiban {
  uang_masuk: number;
  komisi_toko: number;
  titipan_jne: number;
  sudah_disetor: number;
  sisa_kewajiban: number;
}

// ---------- Reports (backend/app/services/reports.py) ----------
export interface ReportKategoriRow {
  kategori: string;
  cup: number;
  penjualan: number;
}

export interface ReportMenuTerlarisRow {
  menu_item_id: number;
  nama: string;
  qty: number;
  penjualan: number;
}

export interface ReportPerHariRow {
  tanggal: string;
  penjualan: number;
  laba_kotor: number;
  cup: number;
  nontunai: number;
  pengeluaran: number;
}

export interface ReportShiftRow {
  id: number;
  tanggal: string;
  lokasi: Lokasi;
  karyawan: string;
  status: ShiftStatus;
  setoran_tunai: number | null;
  selisih: number | null;
  alasan_selisih: string | null;
}

export interface ReportPeriode {
  mulai: string;
  selesai: string;
  fnb: {
    penjualan: number;
    hpp: number;
    laba_kotor: number;
    cup_terjual: number;
    per_kategori: ReportKategoriRow[];
    per_lokasi: Record<string, number>;
    nontunai: number;
    nontunai_per_metode: Record<string, number>;
    penjualan_per_metode?: Record<string, number>;
    penjualan_tunai: number;
    menu_terlaris: ReportMenuTerlarisRow[];
  };
  ekspedisi: {
    uang_masuk: number;
    uang_masuk_tunai: number;
    uang_masuk_qris: number;
    komisi_toko: number;
    titipan_jne: number;
    disetor_ke_jne: number;
  };
  pengeluaran: {
    total: number;
    per_kategori: Record<string, number>;
    per_lini: Record<string, number>;
    per_sumber_dana: Record<string, number>;
    /** Bahan baku, es batu, galon: sudah terwakili HPP, tidak mengurangi laba lagi */
    belanja_bahan: number;
    biaya_operasional: number;
  };
  laba_per_lini: {
    fnb: {
      laba_kotor: number;
      pengeluaran: number;
      laba: number;
    };
    ekspedisi: {
      komisi: number;
      pengeluaran: number;
      laba: number;
    };
    umum: {
      pengeluaran: number;
    };
    laba_bersih: number;
  };
  kas: {
    total_setoran_tunai: number;
    total_selisih_laci: number;
    jumlah_shift: number;
    shift_belum_ditutup: number;
  };
  per_hari: ReportPerHariRow[];
  shifts: ReportShiftRow[];
  aktivitas_karyawan: AktivitasKaryawan[];
}

export interface ReportKasUtama {
  mulai: string | null;
  selesai: string | null;
  masuk: {
    setoran_tunai_shift: number;
    nontunai_fnb: number;
    jne_qris: number;
    total: number;
  };
  keluar: {
    pengeluaran_kas_utama: number;
    setoran_ke_jne: number;
    total: number;
  };
  saldo: number;
}

// ---------- Audit ----------
export interface AuditOut {
  id: number;
  waktu: string;
  user_id: number | null;
  sumber: string;
  aksi: string;
  tabel: string;
  record_id: string | null;
  data_lama: string | null;
  data_baru: string | null;
  prev_hash: string;
  hash: string;
}

export interface AuditVerify {
  valid: boolean;
  checked: number;
  broken_at_id: number | null;
  reason: string | null;
}
