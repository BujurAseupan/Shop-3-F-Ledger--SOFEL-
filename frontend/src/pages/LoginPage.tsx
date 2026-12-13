import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import axios from "axios";
import { AlertCircle, Clock, Eye, EyeOff, Loader2, Lock, ShieldAlert } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { extractApiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi"),
  password: z.string().min(1, "Password wajib diisi"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

interface LoginErrorState {
  type: "unauthorized" | "access_hours" | "locked" | "generic";
  message: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<LoginErrorState | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setLoginError(null);
    try {
      const { role } = await login(values.username, values.password);
      navigate(role === "admin" ? "/admin/dashboard" : "/shift", { replace: true });
    } catch (error) {
      const message = extractApiErrorMessage(error, "Gagal masuk. Periksa kembali akun Anda.");
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;

      if (status === 403 && message.toLowerCase().includes("di luar jam akses")) {
        setLoginError({ type: "access_hours", message });
      } else if (status === 429) {
        setLoginError({ type: "locked", message });
      } else if (status === 401) {
        setLoginError({ type: "unauthorized", message });
      } else {
        setLoginError({ type: "generic", message });
      }
    }
  };

  return (
    <div className="min-h-dvh bg-[#F8FAF9] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div
            className="flex size-14 items-center justify-center rounded-2xl bg-[#1B4332] text-white font-extrabold text-xl shadow-sm"
            translate="no"
          >
            3F
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1B4332]" translate="no">
              SOFEL
            </h1>
            <p className="text-sm font-medium text-[#64748B]">
              Shop 3 F Ledger · Toko 3 F (3 Fresh)
            </p>
          </div>
        </div>

        <Card className="border-[#E4EAE6] shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Masuk ke Sistem</CardTitle>
            <CardDescription>
              Gunakan akun kasir atau pemilik untuk mulai mencatat shift dan laporan.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loginError ? (
              <Alert
                variant={loginError.type === "access_hours" ? "warning" : "destructive"}
              >
                {loginError.type === "access_hours" ? (
                  <Clock className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
                ) : loginError.type === "locked" ? (
                  <Lock className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
                ) : loginError.type === "unauthorized" ? (
                  <AlertCircle className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <AlertTitle>
                    {loginError.type === "access_hours"
                      ? "Di Luar Jam Akses Karyawan"
                      : loginError.type === "locked"
                        ? "Akun Dikunci Sementara"
                        : "Login Gagal"}
                  </AlertTitle>
                  <AlertDescription>
                    {loginError.message}
                    {loginError.type === "access_hours"
                      ? " Silakan login kembali saat jam operasional aktif atau hubungi admin."
                      : null}
                  </AlertDescription>
                </div>
              </Alert>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-username">Username</Label>
                <Input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  spellCheck={false}
                  placeholder="Contoh: kasir1…"
                  disabled={isSubmitting}
                  {...register("username")}
                />
                {errors.username ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.username.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Masukkan password…"
                    className="pr-11"
                    disabled={isSubmitting}
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-[#64748B] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Memverifikasi…
                  </>
                ) : (
                  "Masuk"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-[#64748B]">
          Sistem Pencatatan Shift, Penjualan FnB & Ekspedisi JNE · Toko 3 F
        </p>
      </div>
    </div>
  );
}
