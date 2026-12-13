import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Clock, Loader2, Percent, Save } from "lucide-react";
import { listSettingsApi, updateSettingApi } from "@/lib/api";
import type { SettingItem } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/PageHeader";

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const settingsSchema = z.object({
  hpp_persen: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 100, {
      message: "HPP persen harus bilangan bulat 0–100",
    }),
  komisi_jne_persen: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 100, {
      message: "Komisi JNE persen harus bilangan bulat 0–100",
    }),
  jam_akses_mulai: z
    .string()
    .trim()
    .regex(HHMM_REGEX, "Format jam harus HH:MM (contoh: 06:00)"),
  jam_akses_selesai: z
    .string()
    .trim()
    .regex(HHMM_REGEX, "Format jam harus HH:MM (contoh: 23:00)"),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

const SETTING_KEYS: Array<keyof SettingsFormValues> = [
  "hpp_persen",
  "komisi_jne_persen",
  "jam_akses_mulai",
  "jam_akses_selesai",
];

export function AdminSettingsPage() {
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: listSettingsApi,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, dirtyFields },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      hpp_persen: "40",
      komisi_jne_persen: "20",
      jam_akses_mulai: "06:00",
      jam_akses_selesai: "23:00",
    },
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    const byKey = new Map(settingsQuery.data.map((s) => [s.key, s.value]));
    reset({
      hpp_persen: byKey.get("hpp_persen") ?? "40",
      komisi_jne_persen: byKey.get("komisi_jne_persen") ?? "20",
      jam_akses_mulai: byKey.get("jam_akses_mulai") ?? "06:00",
      jam_akses_selesai: byKey.get("jam_akses_selesai") ?? "23:00",
    });
  }, [settingsQuery.data, reset]);

  const saveAllMutation = useMutation({
    mutationFn: async (values: SettingsFormValues) => {
      const changedKeys = SETTING_KEYS.filter((k) => dirtyFields[k]);
      const targets = changedKeys.length > 0 ? changedKeys : SETTING_KEYS;
      const results: SettingItem[] = [];
      for (const key of targets) {
        const updated = await updateSettingApi(key, { value: values[key] });
        results.push(updated);
      }
      return results;
    },
    onSuccess: (updated) => {
      toast.success(`${updated.length} pengaturan berhasil disimpan`);
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
  });

  const descByKey = new Map(
    (settingsQuery.data ?? []).map((s) => [s.key, s.keterangan])
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Global"
        description="Atur persentase HPP, komisi JNE, dan jam akses operasional karyawan. Perubahan persentase hanya berlaku untuk transaksi baru."
      />

      {settingsQuery.isLoading ? (
        <Skeleton className="h-64 w-full max-w-2xl" />
      ) : (
        <form
          onSubmit={handleSubmit((v) => saveAllMutation.mutate(v))}
          className="space-y-5 max-w-2xl"
        >
          {/* Persentase Keuangan */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Percent className="size-4 text-[#1B4332]" aria-hidden="true" />
                Persentase Perhitungan (0–100%)
              </CardTitle>
              <CardDescription>
                Disimpan sebagai snapshot pada setiap transaksi baru sehingga data historis tidak berubah.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="set-hpp">HPP FnB (%)</Label>
                <Input
                  id="set-hpp"
                  type="text"
                  inputMode="numeric"
                  className="max-w-44 tabular-nums"
                  disabled={saveAllMutation.isPending}
                  {...register("hpp_persen")}
                />
                <p className="text-xs text-[#64748B]">
                  {descByKey.get("hpp_persen") ?? "HPP pukul rata sebagai persen harga jual (0-100)"}
                </p>
                {errors.hpp_persen ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.hpp_persen.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-jne">Komisi JNE (%)</Label>
                <Input
                  id="set-jne"
                  type="text"
                  inputMode="numeric"
                  className="max-w-44 tabular-nums"
                  disabled={saveAllMutation.isPending}
                  {...register("komisi_jne_persen")}
                />
                <p className="text-xs text-[#64748B]">
                  {descByKey.get("komisi_jne_persen") ?? "Bagian toko dari uang ekspedisi JNE (0-100)"}
                </p>
                {errors.komisi_jne_persen ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.komisi_jne_persen.message}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* Jam Akses Karyawan */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-[#1B4332]" aria-hidden="true" />
                Jam Akses Karyawan (Format HH:MM)
              </CardTitle>
              <CardDescription>
                Karyawan di luar rentang jam ini ditolak oleh server (HTTP 403). Admin tidak dibatasi.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-jam-mulai">Jam Akses Mulai</Label>
                <Input
                  id="set-jam-mulai"
                  type="text"
                  placeholder="06:00…"
                  className="tabular-nums"
                  disabled={saveAllMutation.isPending}
                  {...register("jam_akses_mulai")}
                />
                <p className="text-xs text-[#64748B]">
                  {descByKey.get("jam_akses_mulai") ?? "Jam paling awal karyawan boleh login (HH:MM)"}
                </p>
                {errors.jam_akses_mulai ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.jam_akses_mulai.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-jam-selesai">Jam Akses Selesai</Label>
                <Input
                  id="set-jam-selesai"
                  type="text"
                  placeholder="23:00…"
                  className="tabular-nums"
                  disabled={saveAllMutation.isPending}
                  {...register("jam_akses_selesai")}
                />
                <p className="text-xs text-[#64748B]">
                  {descByKey.get("jam_akses_selesai") ?? "Jam paling akhir karyawan boleh login (HH:MM)"}
                </p>
                {errors.jam_akses_selesai ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.jam_akses_selesai.message}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Button type="submit" size="lg" disabled={saveAllMutation.isPending}>
            {saveAllMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Menyimpan Pengaturan…
              </>
            ) : (
              <>
                <Save className="size-4" aria-hidden="true" />
                Simpan Pengaturan
              </>
            )}
          </Button>
        </form>
      )}
    </div>
  );
}
