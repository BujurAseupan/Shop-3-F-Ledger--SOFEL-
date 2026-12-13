import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { toast } from "sonner";
import type {
  AuditOut,
  AuditVerify,
  CategoryIn,
  CategoryOut,
  CupMovementIn,
  CupMovementOut,
  CupStockOut,
  CupTypeIn,
  CupTypeOut,
  DepositIn,
  DepositOut,
  ExpenseIn,
  ExpenseKategori,
  ExpenseOut,
  JneKewajiban,
  MenuItemIn,
  MenuItemOut,
  MenuItemUpdate,
  NoncashIn,
  NoncashOut,
  PasswordChange,
  RemittanceIn,
  RemittanceOut,
  ReportKasUtama,
  ReportPeriode,
  SaleOut,
  SalesTallyIn,
  SettingItem,
  SettingUpdate,
  AktivitasKaryawan,
  ShiftAlasan,
  ShiftReopen,
  ShiftClose,
  ShiftCloseResult,
  ShiftOpen,
  ShiftOut,
  ShiftStatus,
  ShiftSummary,
  SumberDana,
  Token,
  UserCreate,
  UserOut,
  UserUpdate,
  VoidRequest,
} from "@/types/api";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() ||
  (import.meta.env.DEV ? "/api/v1" : "http://localhost:8000/api/v1")
).replace(/\/+$/, "");

export const TOKEN_STORAGE_KEY = "sofel_access_token";
export const ROLE_STORAGE_KEY = "sofel_user_role";

// Custom config flag to skip automatic global toast when a page renders its own inline alert
declare module "axios" {
  export interface AxiosRequestConfig {
    suppressGlobalToast?: boolean;
  }
}

type AuthFailureListener = (reason: "unauthorized" | "access_hours", detail: string) => void;
const authFailureListeners = new Set<AuthFailureListener>();

export function onAuthFailure(listener: AuthFailureListener): () => void {
  authFailureListeners.add(listener);
  return () => {
    authFailureListeners.delete(listener);
  };
}

function notifyAuthFailure(reason: "unauthorized" | "access_hours", detail: string) {
  for (const listener of authFailureListeners) {
    listener(reason, detail);
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredSession(token: string, role: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    localStorage.setItem(ROLE_STORAGE_KEY, role);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(ROLE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

interface FastApiErrorPayload {
  detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
}

export function extractApiErrorMessage(error: unknown, fallback = "Terjadi kesalahan pada server"): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as FastApiErrorPayload | undefined;
    if (typeof data?.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      return data.detail
        .map((item) => {
          const field = item.loc?.slice(1).join(".");
          return field ? `${field}: ${item.msg ?? "tidak valid"}` : (item.msg ?? "Input tidak valid");
        })
        .join("; ");
    }
    if (!error.response) {
      return `Tidak dapat terhubung ke server API (${API_BASE_URL}). Pastikan backend berjalan dan origin diizinkan CORS.`;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getStoredToken();
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<FastApiErrorPayload>) => {
    const status = error.response?.status;
    const url = error.config?.url ?? "";
    const suppressToast = error.config?.suppressGlobalToast === true;
    const isLoginRequest = url.includes("/auth/login");
    const detail = extractApiErrorMessage(error);

    if (status === 401 && !isLoginRequest) {
      clearStoredSession();
      toast.error("Sesi berakhir, silakan login ulang", { id: "session-expired" });
      notifyAuthFailure("unauthorized", "Sesi berakhir, silakan login ulang");
    } else if (status === 403) {
      if (detail.toLowerCase().includes("di luar jam akses")) {
        notifyAuthFailure("access_hours", detail);
      }
      if (!suppressToast) {
        toast.error(detail, { id: `err-403-${detail}` });
      }
    } else if (status === 400 || status === 404 || status === 409 || status === 422 || status === 429) {
      if (!suppressToast) {
        toast.error(detail);
      }
    } else if (!suppressToast && !isLoginRequest) {
      toast.error(detail);
    }

    return Promise.reject(error);
  }
);

// ==================== API FUNCTIONS ====================

// --- Auth ---
export async function loginApi(username: string, password: string): Promise<Token> {
  // WAJIB application/x-www-form-urlencoded (OAuth2PasswordRequestForm)
  const form = new URLSearchParams();
  form.set("username", username);
  form.set("password", password);
  const { data } = await apiClient.post<Token>("/auth/login", form, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    suppressGlobalToast: true,
  });
  return data;
}

export async function getMeApi(): Promise<UserOut> {
  const { data } = await apiClient.get<UserOut>("/auth/me", {
    suppressGlobalToast: true,
  });
  return data;
}

export async function changePasswordApi(payload: PasswordChange): Promise<void> {
  await apiClient.post("/auth/ganti-password", payload);
}

// --- Shifts ---
export interface ListShiftsParams {
  mulai?: string;
  selesai?: string;
  status?: ShiftStatus;
  user_id?: number;
  limit?: number;
  offset?: number;
}

export async function getActiveShiftApi(): Promise<ShiftOut | null> {
  const { data } = await apiClient.get<ShiftOut | null>("/shifts/aktif");
  return data;
}

export async function openShiftApi(payload: ShiftOpen): Promise<ShiftOut> {
  const { data } = await apiClient.post<ShiftOut>("/shifts", payload);
  return data;
}

export async function listShiftsApi(params?: ListShiftsParams): Promise<ShiftOut[]> {
  const { data } = await apiClient.get<ShiftOut[]>("/shifts", { params });
  return data;
}

export async function getShiftApi(shiftId: number): Promise<ShiftOut> {
  const { data } = await apiClient.get<ShiftOut>(`/shifts/${shiftId}`);
  return data;
}

export async function getShiftSummaryApi(shiftId: number): Promise<ShiftSummary> {
  const { data } = await apiClient.get<ShiftSummary>(`/shifts/${shiftId}/ringkasan`);
  return data;
}

export async function closeShiftApi(shiftId: number, payload: ShiftClose): Promise<ShiftCloseResult> {
  const { data } = await apiClient.post<ShiftCloseResult>(`/shifts/${shiftId}/tutup`, payload);
  return data;
}

export async function setShiftAlasanApi(shiftId: number, payload: ShiftAlasan): Promise<ShiftOut> {
  const { data } = await apiClient.patch<ShiftOut>(`/shifts/${shiftId}/alasan`, payload);
  return data;
}

export async function getShiftActivityApi(shiftId: number): Promise<AktivitasKaryawan[]> {
  const { data } = await apiClient.get<AktivitasKaryawan[]>(`/shifts/${shiftId}/aktivitas`);
  return data;
}

export async function reopenShiftApi(shiftId: number, payload: ShiftReopen): Promise<ShiftOut> {
  const { data } = await apiClient.post<ShiftOut>(`/shifts/${shiftId}/buka-ulang`, payload);
  return data;
}

// --- Sales & Noncash ---
export async function addSalesApi(shiftId: number, payload: SalesTallyIn): Promise<SaleOut[]> {
  const { data } = await apiClient.post<SaleOut[]>(`/shifts/${shiftId}/sales`, payload);
  return data;
}

export async function listSalesApi(shiftId: number, termasuk_void = false): Promise<SaleOut[]> {
  const { data } = await apiClient.get<SaleOut[]>(`/shifts/${shiftId}/sales`, {
    params: { termasuk_void },
  });
  return data;
}

export async function voidSaleApi(saleId: number, payload: VoidRequest): Promise<SaleOut> {
  const { data } = await apiClient.post<SaleOut>(`/sales/${saleId}/void`, payload);
  return data;
}

export async function addNoncashApi(shiftId: number, payload: NoncashIn): Promise<NoncashOut> {
  const { data } = await apiClient.post<NoncashOut>(`/shifts/${shiftId}/noncash`, payload);
  return data;
}

export async function listNoncashApi(shiftId: number, termasuk_void = false): Promise<NoncashOut[]> {
  const { data } = await apiClient.get<NoncashOut[]>(`/shifts/${shiftId}/noncash`, {
    params: { termasuk_void },
  });
  return data;
}

export async function voidNoncashApi(paymentId: number, payload: VoidRequest): Promise<NoncashOut> {
  const { data } = await apiClient.post<NoncashOut>(`/noncash/${paymentId}/void`, payload);
  return data;
}

// --- Expenses ---
export interface ListExpensesParams {
  mulai?: string;
  selesai?: string;
  shift_id?: number;
  kategori?: ExpenseKategori;
  sumber_dana?: SumberDana;
  termasuk_void?: boolean;
  limit?: number;
  offset?: number;
}

export async function createExpenseApi(payload: ExpenseIn): Promise<ExpenseOut> {
  const { data } = await apiClient.post<ExpenseOut>("/expenses", payload);
  return data;
}

export async function listExpensesApi(params?: ListExpensesParams): Promise<ExpenseOut[]> {
  const { data } = await apiClient.get<ExpenseOut[]>("/expenses", { params });
  return data;
}

export async function voidExpenseApi(expenseId: number, payload: VoidRequest): Promise<ExpenseOut> {
  const { data } = await apiClient.post<ExpenseOut>(`/expenses/${expenseId}/void`, payload);
  return data;
}

// --- JNE ---
export interface ListDepositsParams {
  mulai?: string;
  selesai?: string;
  shift_id?: number;
  termasuk_void?: boolean;
  limit?: number;
  offset?: number;
}

export async function createDepositApi(payload: DepositIn): Promise<DepositOut> {
  const { data } = await apiClient.post<DepositOut>("/jne/deposits", payload);
  return data;
}

export async function listDepositsApi(params?: ListDepositsParams): Promise<DepositOut[]> {
  const { data } = await apiClient.get<DepositOut[]>("/jne/deposits", { params });
  return data;
}

export async function voidDepositApi(depositId: number, payload: VoidRequest): Promise<DepositOut> {
  const { data } = await apiClient.post<DepositOut>(`/jne/deposits/${depositId}/void`, payload);
  return data;
}

export interface ListRemittancesParams {
  mulai?: string;
  selesai?: string;
  termasuk_void?: boolean;
}

export async function createRemittanceApi(payload: RemittanceIn): Promise<RemittanceOut> {
  const { data } = await apiClient.post<RemittanceOut>("/jne/remittances", payload);
  return data;
}

export async function listRemittancesApi(params?: ListRemittancesParams): Promise<RemittanceOut[]> {
  const { data } = await apiClient.get<RemittanceOut[]>("/jne/remittances", { params });
  return data;
}

export async function voidRemittanceApi(remittanceId: number, payload: VoidRequest): Promise<RemittanceOut> {
  const { data } = await apiClient.post<RemittanceOut>(`/jne/remittances/${remittanceId}/void`, payload);
  return data;
}

export async function getJneKewajibanApi(sampai?: string): Promise<JneKewajiban> {
  const { data } = await apiClient.get<JneKewajiban>("/jne/kewajiban", {
    params: sampai ? { sampai } : undefined,
  });
  return data;
}

// --- Menu ---
export async function listCategoriesApi(): Promise<CategoryOut[]> {
  const { data } = await apiClient.get<CategoryOut[]>("/menu/categories");
  return data;
}

export async function createCategoryApi(payload: CategoryIn): Promise<CategoryOut> {
  const { data } = await apiClient.post<CategoryOut>("/menu/categories", payload);
  return data;
}

export async function listMenuItemsApi(params?: {
  aktif?: boolean;
  category_id?: number;
}): Promise<MenuItemOut[]> {
  const { data } = await apiClient.get<MenuItemOut[]>("/menu/items", { params });
  return data;
}

export async function createMenuItemApi(payload: MenuItemIn): Promise<MenuItemOut> {
  const { data } = await apiClient.post<MenuItemOut>("/menu/items", payload);
  return data;
}

export async function updateMenuItemApi(itemId: number, payload: MenuItemUpdate): Promise<MenuItemOut> {
  const { data } = await apiClient.patch<MenuItemOut>(`/menu/items/${itemId}`, payload);
  return data;
}

// --- Cups ---
export async function listCupTypesApi(): Promise<CupTypeOut[]> {
  const { data } = await apiClient.get<CupTypeOut[]>("/cups/types");
  return data;
}

export async function createCupTypeApi(payload: CupTypeIn): Promise<CupTypeOut> {
  const { data } = await apiClient.post<CupTypeOut>("/cups/types", payload);
  return data;
}

export async function getCupStockApi(): Promise<CupStockOut[]> {
  const { data } = await apiClient.get<CupStockOut[]>("/cups/stock");
  return data;
}

export async function listCupMovementsApi(params?: {
  cup_type_id?: number;
  limit?: number;
  offset?: number;
}): Promise<CupMovementOut[]> {
  const { data } = await apiClient.get<CupMovementOut[]>("/cups/movements", { params });
  return data;
}

export async function createCupMovementApi(payload: CupMovementIn): Promise<CupMovementOut> {
  const { data } = await apiClient.post<CupMovementOut>("/cups/movements", payload);
  return data;
}

// --- Users ---
export async function listUsersApi(): Promise<UserOut[]> {
  const { data } = await apiClient.get<UserOut[]>("/users");
  return data;
}

export async function createUserApi(payload: UserCreate): Promise<UserOut> {
  const { data } = await apiClient.post<UserOut>("/users", payload);
  return data;
}

export async function updateUserApi(userId: number, payload: UserUpdate): Promise<UserOut> {
  const { data } = await apiClient.patch<UserOut>(`/users/${userId}`, payload);
  return data;
}

export interface UserDeleteResult {
  id: number;
  mode: "permanen" | "arsip";
  pesan: string;
}

export async function deleteUserApi(userId: number): Promise<UserDeleteResult> {
  const { data } = await apiClient.delete<UserDeleteResult>(`/users/${userId}`);
  return data;
}

// --- Settings ---
export async function listSettingsApi(): Promise<SettingItem[]> {
  const { data } = await apiClient.get<SettingItem[]>("/settings");
  return data;
}

export async function updateSettingApi(key: string, payload: SettingUpdate): Promise<SettingItem> {
  const { data } = await apiClient.put<SettingItem>(`/settings/${key}`, payload);
  return data;
}

// --- Reports ---
export async function getDailyReportApi(tanggal?: string): Promise<ReportPeriode> {
  const { data } = await apiClient.get<ReportPeriode>("/reports/harian", {
    params: tanggal ? { tanggal } : undefined,
  });
  return data;
}

export async function getPeriodReportApi(
  mulai: string,
  selesai: string,
  top_n = 10
): Promise<ReportPeriode> {
  const { data } = await apiClient.get<ReportPeriode>("/reports/periode", {
    params: { mulai, selesai, top_n },
  });
  return data;
}

export async function getKasUtamaReportApi(params?: {
  mulai?: string;
  selesai?: string;
}): Promise<ReportKasUtama> {
  const { data } = await apiClient.get<ReportKasUtama>("/reports/kas-utama", { params });
  return data;
}

// --- Audit Logs ---
export interface ListAuditLogsParams {
  tabel?: string;
  user_id?: number;
  limit?: number;
  offset?: number;
}

export async function listAuditLogsApi(params?: ListAuditLogsParams): Promise<AuditOut[]> {
  const { data } = await apiClient.get<AuditOut[]>("/audit-logs", { params });
  return data;
}

export async function verifyAuditLogsApi(): Promise<AuditVerify> {
  const { data } = await apiClient.get<AuditVerify>("/audit-logs/verify");
  return data;
}
