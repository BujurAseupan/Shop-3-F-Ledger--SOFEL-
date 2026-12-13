import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Clock,
  Coffee,
  CupSoda,
  History,
  KeyRound,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ROLE_LABELS } from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChangePasswordModal } from "@/components/shared/ChangePasswordModal";

interface NavItem {
  to: string;
  label: string;
  icon: typeof BarChart3;
  end?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    title: "Ringkasan",
    items: [
      { to: "/admin/dashboard", label: "Dashboard & Laporan", icon: BarChart3 },
    ],
  },
  {
    title: "Operasional",
    items: [
      { to: "/admin/shifts", label: "Semua Shift", icon: Clock },
      { to: "/admin/expenses", label: "Pengeluaran", icon: Wallet },
      { to: "/admin/jne", label: "Ekspedisi JNE", icon: Package },
    ],
  },
  {
    title: "Master Data",
    items: [
      { to: "/admin/menu", label: "Menu & Kategori", icon: Coffee },
      { to: "/admin/cups", label: "Stok Cup", icon: CupSoda },
    ],
  },
  {
    title: "Sistem",
    items: [
      { to: "/admin/users", label: "Pengguna", icon: Users },
      { to: "/admin/settings", label: "Pengaturan", icon: Settings },
      { to: "/admin/audit", label: "Audit Log", icon: ShieldCheck },
    ],
  },
  {
    title: "Mode Kasir",
    items: [
      { to: "/shift", label: "Shift Aktif Saya", icon: Store, end: true },
      { to: "/shift/riwayat", label: "Riwayat Shift Saya", icon: History },
    ],
  },
];

const KARYAWAN_NAV_ITEMS: NavItem[] = [
  { to: "/shift", label: "Shift Aktif", icon: Store, end: true },
  { to: "/shift/riwayat", label: "Riwayat Shift", icon: History },
];

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5" translate="no">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] text-white font-bold text-sm shadow-xs">
        3F
      </div>
      <div className="min-w-0 leading-tight">
        <p className="text-sm font-extrabold tracking-tight text-[#1B4332] truncate">
          SOFEL
        </p>
        <p className="text-[11px] font-medium text-[#64748B] truncate">
          Toko 3 F · 3 Fresh
        </p>
      </div>
    </div>
  );
}

function AdminSidebarLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Navigasi Admin" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            {group.title}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]",
                    isActive
                      ? "bg-[#E8F5EE] text-[#1B4332] font-semibold"
                      : "text-[#334155] hover:bg-[#F1F5F3] hover:text-[#1B4332]"
                  )
                }
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppLayout() {
  const { user, logout, accessHoursError, clearAccessHoursError } = useAuth();
  const navigate = useNavigate();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  if (!user) return null;

  const isAdmin = user.role === "admin";

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const userMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex min-h-10 items-center gap-2 rounded-xl border border-[#E4EAE6] bg-white px-3 py-1.5 text-left transition-colors hover:bg-[#F8FAF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332] cursor-pointer"
          aria-label="Menu akun pengguna"
        >
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#E8F5EE] text-xs font-bold text-[#1B4332]">
            {user.nama.slice(0, 2).toUpperCase()}
          </div>
          <div className="hidden min-w-0 sm:block">
            <p className="max-w-32 truncate text-xs font-semibold text-[#0F172A]">
              {user.nama}
            </p>
            <p className="text-[11px] text-[#64748B]">{ROLE_LABELS[user.role]}</p>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <p className="font-semibold text-[#0F172A] truncate">{user.nama}</p>
          <p className="text-xs font-normal text-[#64748B] truncate">
            @{user.username} · {ROLE_LABELS[user.role]}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setPasswordModalOpen(true)}>
          <KeyRound className="size-4" aria-hidden="true" />
          Ganti Password
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={handleLogout}
          className="text-[#DC2626] focus:bg-red-50 focus:text-[#DC2626]"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const accessBanner = accessHoursError ? (
    <Alert variant="warning" className="mb-4">
      <Clock className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <AlertTitle>Akses Dibatasi</AlertTitle>
        <AlertDescription>
          {accessHoursError}. Karyawan hanya dapat menggunakan sistem selama jam akses operasional yang diatur admin.
        </AlertDescription>
      </div>
      <button
        type="button"
        onClick={clearAccessHoursError}
        aria-label="Tutup peringatan"
        className="rounded-md p-1 text-amber-800 hover:bg-amber-100 cursor-pointer"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </Alert>
  ) : null;

  // ==================== ADMIN SHELL (Sidebar Desktop + Collapsible Sheet Mobile) ====================
  if (isAdmin) {
    return (
      <div className="min-h-dvh bg-[#F8FAF9] flex">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1B4332] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Langsung ke konten utama
        </a>

        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E4EAE6] bg-white z-30">
          <div className="flex h-16 items-center justify-between border-b border-[#E4EAE6] px-4">
            <BrandMark />
            <Badge variant="default" className="text-[10px]">
              Admin
            </Badge>
          </div>
          <AdminSidebarLinks />
          <div className="border-t border-[#E4EAE6] p-3">
            <div className="flex items-center gap-2 rounded-lg bg-[#F8FAF9] px-3 py-2 text-xs text-[#64748B]">
              <UserCheck className="size-4 shrink-0 text-[#1B4332]" aria-hidden="true" />
              <span className="truncate font-medium text-[#0F172A]">{user.nama}</span>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
          <SheetContent side="left" className="p-0">
            <SheetHeader className="border-b border-[#E4EAE6] px-4 py-4">
              <SheetTitle className="sr-only">Menu Navigasi SOFEL</SheetTitle>
              <BrandMark />
            </SheetHeader>
            <AdminSidebarLinks onNavigate={() => setMobileSidebarOpen(false)} />
          </SheetContent>
        </Sheet>

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col min-w-0 lg:pl-64">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E4EAE6] bg-white/95 backdrop-blur-xs px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Buka menu navigasi"
                onClick={() => setMobileSidebarOpen(true)}
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
              <div className="lg:hidden">
                <BrandMark />
              </div>
              <div className="hidden lg:flex items-center gap-2 text-xs text-[#64748B]">
                <Receipt className="size-4 text-[#1B4332]" aria-hidden="true" />
                <span>Shop 3 F Ledger · Pencatatan FnB & Ekspedisi JNE</span>
              </div>
            </div>
            <div className="flex items-center gap-2">{userMenu}</div>
          </header>

          <main
            id="main-content"
            className="flex-1 px-4 py-5 sm:px-6 lg:px-8 w-full"
          >
            {accessBanner}
            <Outlet />
          </main>
        </div>

        <ChangePasswordModal
          open={passwordModalOpen}
          onOpenChange={setPasswordModalOpen}
        />
      </div>
    );
  }

  // ==================== KARYAWAN SHELL (Mobile-First + Bottom Tab Nav) ====================
  return (
    <div className="min-h-dvh bg-[#F8FAF9] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1B4332] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Langsung ke konten utama
      </a>

      <header className="sticky top-0 z-20 border-b border-[#E4EAE6] bg-white/95 backdrop-blur-xs">
        <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6 min-w-0">
            <BrandMark />

            {/* Desktop/Tablet Inline Nav */}
            <nav aria-label="Navigasi Kasir" className="hidden sm:flex items-center gap-1.5">
              {KARYAWAN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        "flex min-h-10 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]",
                        isActive
                          ? "bg-[#E8F5EE] text-[#1B4332] font-semibold"
                          : "text-[#475569] hover:bg-[#F1F5F3] hover:text-[#1B4332]"
                      )
                    }
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {userMenu}
        </div>
      </header>

      <main
        id="main-content"
        className="w-full flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 sm:pb-8"
      >
        {accessBanner}
        <Outlet />
      </main>

      {/* Mobile Sticky Bottom Navigation */}
      <nav
        aria-label="Navigasi Bawah Kasir"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-[#E4EAE6] bg-white/95 backdrop-blur-xs sm:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-2">
          {KARYAWAN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                    isActive
                      ? "text-[#1B4332] font-semibold bg-[#E8F5EE]/60"
                      : "text-[#64748B]"
                  )
                }
              >
                <Icon className="size-5" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <ChangePasswordModal
        open={passwordModalOpen}
        onOpenChange={setPasswordModalOpen}
      />
    </div>
  );
}
