import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { CheckCircle2, Loader2, MapPin, PlayCircle, ShieldCheck, Store, Sun } from "lucide-react";
import { openShiftApi } from "@/lib/api";
import type { Lokasi } from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RupiahInput } from "@/components/shared/RupiahInput";

const openShiftSchema = z.object({
  lokasi: z.enum(["toko", "cfd"]),
  modal_awal: z
    .number({ error: "Modal awal harus berupa angka bulat" })
    .int("Modal awal harus bilangan bulat")
    .min(0, "Modal awal minimal Rp0"),
});

type OpenShiftValues = z.infer<typeof openShiftSchema>;

const LOKASI_OPTIONS: Array<{ value: Lokasi; label: string; desc: string; icon: typeof Store }> = [
  {
    value: "toko",
    label: "Toko",
    desc: "Operasional harian di outlet Toko 3 F",
    icon: Store,
  },
  {
    value: "cfd",
    label: "CFD",
    desc: "Stand Car Free Day",
    icon: Sun,
  },
];

export function OpenShiftCard() {
  const queryClient = useQueryClient();

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<OpenShiftValues>({
    resolver: zodResolver(openShiftSchema),
    defaultValues: {
      lokasi: "toko",
      modal_awal: 0,
    },
  });

  const selectedLokasi = watch("lokasi");

  const mutation = useMutation({
    mutationFn: (values: OpenShiftValues) => openShiftApi(values),
    onSuccess: (shift) => {
      toast.success(`Shift #${shift.id} berhasil dibuka`);
      void queryClient.invalidateQueries({ queryKey: ["shift", "aktif"] });
      void queryClient.invalidateQueries({ queryKey: ["shifts"] });
    },
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      <Card className="lg:col-span-8">
        <CardHeader>
          <div className="mb-1 flex size-11 items-center justify-center rounded-xl bg-[#E8F5EE] text-[#1B4332]">
            <PlayCircle className="size-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">Buka Laci Hari Ini</CardTitle>
          <CardDescription>
            Laci belum dibuka. Karyawan yang datang pertama membuka laci: pilih lokasi dan isi modal awal uang kembalian. Karyawan berikutnya langsung mencatat ke laci yang sama.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleSubmit((values) => mutation.mutate(values))}
            className="space-y-5"
          >
            <div className="space-y-2">
              <Label>Lokasi Shift</Label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Pilih lokasi shift">
                {LOKASI_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedLokasi === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setValue("lokasi", opt.value, { shouldValidate: true })}
                      className={cn(
                        "flex min-h-18 items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]",
                        active
                          ? "border-[#1B4332] bg-[#E8F5EE]/70 text-[#1B4332]"
                          : "border-[#E4EAE6] bg-white text-[#334155] hover:bg-[#F8FAF9]"
                      )}
                    >
                      <div
                        className={cn(
                          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg",
                          active ? "bg-[#1B4332] text-white" : "bg-[#F1F5F3] text-[#64748B]"
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{opt.label}</p>
                        <p className="text-xs text-[#64748B] leading-snug">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {errors.lokasi ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {errors.lokasi.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="open-modal-awal">Modal Awal Laci (Rp)</Label>
              <Controller
                control={control}
                name="modal_awal"
                render={({ field }) => (
                  <RupiahInput
                    id="open-modal-awal"
                    value={field.value}
                    onValueChange={(v) => field.onChange(v ?? 0)}
                    placeholder="100.000…"
                    disabled={mutation.isPending}
                  />
                )}
              />
              <p className="text-xs text-[#64748B]">
                Total uang tunai kembalian yang ada di laci saat memulai shift.
              </p>
              {errors.modal_awal ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {errors.modal_awal.message}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto sm:min-w-56"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Membuka Shift…
                </>
              ) : (
                <>
                  <MapPin className="size-4" aria-hidden="true" />
                  Buka Shift Sekarang
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-4 border-[#1B4332]/15 bg-[#E8F5EE]/35">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base text-[#1B4332]">
            <ShieldCheck className="size-5" aria-hidden="true" />
            Panduan Alur Shift Kasir
          </CardTitle>
          <CardDescription>
            Urutan pencatatan selama shift berjalan hingga tutup shift.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[#334155]">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-[#1B4332] mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">
              <strong>1. Buka Shift:</strong> Pilih lokasi (Toko/CFD) dan catat uang kembalian awal di laci.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-[#1B4332] mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">
              <strong>2. Catat Transaksi:</strong> Isi Tally penjualan cup, pembayaran Nontunai, Belanja Laci, dan Uang JNE.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-[#1B4332] mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">
              <strong>3. Koreksi Void-Only:</strong> Salah input? Gunakan tombol <strong>Void</strong> dengan alasan selama laci masih buka. Setelah ditutup, minta admin membuka ulang.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="size-4 shrink-0 text-[#1B4332] mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed">
              <strong>4. Tutup Laci:</strong> Di akhir hari, siapa pun yang bertugas menghitung uang fisik laci &amp; setoran tunai lalu menutup laci.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
