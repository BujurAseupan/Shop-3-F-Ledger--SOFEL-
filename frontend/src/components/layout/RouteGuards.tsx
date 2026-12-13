import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

function FullPageLoader() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#F8FAF9]">
      <div className="flex size-12 items-center justify-center rounded-xl bg-[#1B4332] text-white font-bold text-base shadow-sm">
        3F
      </div>
      <div className="flex items-center gap-2 text-sm text-[#64748B]">
        <Loader2 className="size-4 animate-spin text-[#1B4332]" aria-hidden="true" />
        <span>Memuat sesi…</span>
      </div>
    </div>
  );
}

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullPageLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function AdminRoute() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <FullPageLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "admin") {
    return <Navigate to="/shift" replace />;
  }

  return <Outlet />;
}

export function GuestOnlyRoute() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <FullPageLoader />;
  }

  if (user) {
    return (
      <Navigate
        to={user.role === "admin" ? "/admin/dashboard" : "/shift"}
        replace
      />
    );
  }

  return <Outlet />;
}

export function HomeRedirect() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <FullPageLoader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Navigate
      to={user.role === "admin" ? "/admin/dashboard" : "/shift"}
      replace
    />
  );
}
