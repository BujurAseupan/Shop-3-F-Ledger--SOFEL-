import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import { changePasswordApi } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const changePasswordSchema = z
  .object({
    password_lama: z.string().min(1, "Password lama wajib diisi"),
    password_baru: z
      .string()
      .min(8, "Password baru minimal 8 karakter")
      .max(128, "Password baru maksimal 128 karakter"),
    konfirmasi_password: z.string().min(1, "Konfirmasi password wajib diisi"),
  })
  .refine((v) => v.password_baru === v.konfirmasi_password, {
    message: "Konfirmasi password tidak cocok",
    path: ["konfirmasi_password"],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

interface ChangePasswordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChangePasswordModal({ open, onOpenChange }: ChangePasswordModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      password_lama: "",
      password_baru: "",
      konfirmasi_password: "",
    },
  });

  useEffect(() => {
    if (!open) {
      reset();
    }
  }, [open, reset]);

  const mutation = useMutation({
    mutationFn: (values: ChangePasswordValues) =>
      changePasswordApi({
        password_lama: values.password_lama,
        password_baru: values.password_baru,
      }),
    onSuccess: () => {
      toast.success("Password berhasil diperbarui");
      reset();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-5 text-[#1B4332]" aria-hidden="true" />
            Ganti Password
          </DialogTitle>
          <DialogDescription>
            Masukkan password saat ini dan password baru (minimal 8 karakter).
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="cp-old">Password Lama</Label>
            <Input
              id="cp-old"
              type="password"
              autoComplete="current-password"
              placeholder="Masukkan password saat ini…"
              disabled={mutation.isPending}
              {...register("password_lama")}
            />
            {errors.password_lama ? (
              <p className="text-xs font-medium text-[#DC2626]" role="alert">
                {errors.password_lama.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cp-new">Password Baru</Label>
            <Input
              id="cp-new"
              type="password"
              autoComplete="new-password"
              placeholder="Minimal 8 karakter…"
              disabled={mutation.isPending}
              {...register("password_baru")}
            />
            {errors.password_baru ? (
              <p className="text-xs font-medium text-[#DC2626]" role="alert">
                {errors.password_baru.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cp-confirm">Konfirmasi Password Baru</Label>
            <Input
              id="cp-confirm"
              type="password"
              autoComplete="new-password"
              placeholder="Ulangi password baru…"
              disabled={mutation.isPending}
              {...register("konfirmasi_password")}
            />
            {errors.konfirmasi_password ? (
              <p className="text-xs font-medium text-[#DC2626]" role="alert">
                {errors.konfirmasi_password.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Menyimpan…
                </>
              ) : (
                "Simpan Password"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
