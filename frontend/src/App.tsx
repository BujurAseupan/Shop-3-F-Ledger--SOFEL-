import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { Loader2 } from "lucide-react";
import { AuthProvider } from "@/contexts/AuthContext";
import {
  AdminRoute,
  GuestOnlyRoute,
  HomeRedirect,
  ProtectedRoute,
} from "@/components/layout/RouteGuards";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoginPage } from "@/pages/LoginPage";
import { ShiftActivePage } from "@/pages/shift/ShiftActivePage";
import { ShiftHistoryPage } from "@/pages/shift/ShiftHistoryPage";

// Lazy-load halaman Admin agar bundle kasir mobile tetap ringan (Recharts tidak ikut termuat untuk karyawan)
const DashboardPage = lazy(() =>
  import("@/pages/admin/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const AdminShiftsPage = lazy(() =>
  import("@/pages/admin/AdminShiftsPage").then((m) => ({ default: m.AdminShiftsPage }))
);
const AdminExpensesPage = lazy(() =>
  import("@/pages/admin/AdminExpensesPage").then((m) => ({ default: m.AdminExpensesPage }))
);
const AdminJnePage = lazy(() =>
  import("@/pages/admin/AdminJnePage").then((m) => ({ default: m.AdminJnePage }))
);
const AdminMenuPage = lazy(() =>
  import("@/pages/admin/AdminMenuPage").then((m) => ({ default: m.AdminMenuPage }))
);
const AdminCupsPage = lazy(() =>
  import("@/pages/admin/AdminCupsPage").then((m) => ({ default: m.AdminCupsPage }))
);
const AdminUsersPage = lazy(() =>
  import("@/pages/admin/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage }))
);
const AdminSettingsPage = lazy(() =>
  import("@/pages/admin/AdminSettingsPage").then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminAuditPage = lazy(() =>
  import("@/pages/admin/AdminAuditPage").then((m) => ({ default: m.AdminAuditPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
    mutations: {
      retry: 0,
    },
  },
});

function PageFallback() {
  return (
    <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-[#64748B]">
      <Loader2 className="size-4 animate-spin text-[#1B4332]" aria-hidden="true" />
      <span>Memuat halaman…</span>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<HomeRedirect />} />

              <Route element={<GuestOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  {/* Modul Karyawan (juga bisa diakses Admin) */}
                  <Route path="/shift" element={<ShiftActivePage />} />
                  <Route path="/shift/riwayat" element={<ShiftHistoryPage />} />

                  {/* Modul Admin */}
                  <Route element={<AdminRoute />}>
                    <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                    <Route path="/admin/dashboard" element={<DashboardPage />} />
                    <Route path="/admin/shifts" element={<AdminShiftsPage />} />
                    <Route path="/admin/expenses" element={<AdminExpensesPage />} />
                    <Route path="/admin/jne" element={<AdminJnePage />} />
                    <Route path="/admin/menu" element={<AdminMenuPage />} />
                    <Route path="/admin/cups" element={<AdminCupsPage />} />
                    <Route path="/admin/users" element={<AdminUsersPage />} />
                    <Route path="/admin/settings" element={<AdminSettingsPage />} />
                    <Route path="/admin/audit" element={<AdminAuditPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<HomeRedirect />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            className: "font-sans",
          }}
        />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
