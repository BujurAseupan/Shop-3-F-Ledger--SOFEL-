import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { closeShiftApi, setShiftAlasanApi } from "@/lib/api";
import { formatRupiah, formatRupiahSigned } from "@/lib/format";
import type { ShiftCloseResult, ShiftOut } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { RupiahInput } from "@/components/shared/RupiahInput";

const closeShiftSchema = z.object({
  uang_fisik_akhir: z
    .number({ error: "Uang fisik akhir wajib diisi" })
    .int("Harus bilangan bulat")
    .min(0, "Minimal Rp0"),
  setoran_tunai: z
    .number({ error: "Setoran tunai wajib diisi" })
    .int("Harus bilangan bulat")
    .min(0, "Minimal Rp0"),
  alasan_selisih: z.string().max(500, "Maksimal 500 karakter").optional(),
});

const alasanSchema = z.object({
  alasan_selisih: z
    .string()
    .trim()
    .min(3, "Alasan selisih minimal 3 karakter")
    .max(500, "Maksimal 500 karakter"),
});

type CloseShiftValues = z.infer<typeof closeShiftSchema>;
type AlasanValues = z.infer<typeof alasanSchema>;

interface CloseShiftModalProps {
  shift: ShiftOut;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFinished: () => void;
}

export function CloseShiftModal({
  shift,
  open,
  onOpenChange,
  onFinished,
}: CloseShiftModalProps) {
  const queryClient = useQueryClient();
  const [closeResult, setCloseResult] = useState<ShiftCloseResult | null>(null);
  const [alasanSaved, setAlasanSaved] = useState(false);

  const closeForm = useForm<CloseShiftValues>({
    resolver: zodResolver(closeShiftSchema),
    defaultValues: {
      uang_fisik_akhir: undefined as unknown as number,
      setoran_tunai: undefined as unknown as number,
      alasan_selisih: "",
    },
  });

  const alasanForm = useForm<AlasanValues>({
    resolver: zodResolver(alasanSchema),
    defaultValues: { alasan_selisih: "" },
  });

  useEffect(() => {
    if (!open) {
      closeForm.reset({
        uang_fisik_akhir: undefined as unknown as number,
        setoran_tunai: undefined as unknown as number,
        alasan_selisih: "",
      });
      alasanForm.reset({ alasan_selisih: "" });
      setCloseResult(null);
      setAlasanSaved(false);
    }
  }, [open, closeForm, alasanForm]);

  const closeMutation = useMutation({
    mutationFn: (values: CloseShiftValues) =>
      closeShiftApi(shift.id, {
        uang_fisik_akhir: values.uang_fisik_akhir,
        setoran_tunai: values.setoran_tunai,
        alasan_selisih: values.alasan_selisih?.trim() || undefined,
      }),
    onSuccess: (res) => {
      toast.success(`Shift #${res.shift.id} berhasil ditutup`);
      setCloseResult(res);
      void queryClient.invalidateQueries({ queryKey: ["shifts"] });
    },
  });

  const alasanMutation = useMutation({
    mutationFn: (values: AlasanValues) =>
      setShiftAlasanApi(closeResult!.shift.id, values),
    onSuccess: (updatedShift) => {
      toast.success("Alasan selisih berhasil disimpan");
      setAlasanSaved(true);
      setCloseResult((prev) =>
        prev
          ? {
              shift: updatedShift,
              ringkasan: { ...prev.ringkasan, perlu_alasan: false },
            }
          : null
      );
      void queryClient.invalidateQueries({ queryKey: ["shifts"] });
    },
  });

  const handleDone = () => {
    void queryClient.invalidateQueries({ queryKey: ["shift", "aktif"] });
    void queryClient.invalidateQueries({ queryKey: ["shifts"] });
    onFinished();
    onOpenChange(false);
  };

  const selisih = closeResult?.ringkasan.selisih ?? 0;
  const perluAlasan = Boolean(closeResult?.ringkasan.perlu_alasan) && !alasanSaved;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // Setelah shift ditutup, refresh shift aktif saat dialog ditutup
        if (!nextOpen && closeResult) {
          handleDone();
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-lg">
        {!closeResult ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Lock className="size-5 text-[#1B4332]" aria-hidden="true" />
                Tutup Shift #{shift.id}
              </DialogTitle>
              <DialogDescription>
                Hitung fisik uang di laci terlebih dahulu. Pastikan seluruh tally penjualan,
                nontunai, belanja laci, dan uang JNE dari semua karyawan sudah dicatat sebelum menutup laci.
              </DialogDescription>
            </DialogHeader>

            <Alert variant="default">
              <ShieldCheck className="size-5 shrink-0 text-[#1B4332]" aria-hidden="true" />
              <AlertDescription className="text-xs">
                <strong>Hitung dulu, baru lihat:</strong> angka laci seharusnya tidak ditampilkan ke
                karyawan sebelum laci ditutup, jadi masukkan hasil hitung uang fisik yang sebenarnya.
                Selisih adalah tanggung jawab bersama untuk laci hari ini.
              </AlertDescription>
            </Alert>

            <form
              onSubmit={closeForm.handleSubmit((values) => closeMutation.mutate(values))}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="close-uang-fisik">
                  Uang Fisik Akhir di Laci (Rp)
                </Label>
                <Controller
                  control={closeForm.control}
                  name="uang_fisik_akhir"
                  render={({ field }) => (
                    <RupiahInput
                      id="close-uang-fisik"
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder="Sisa uang di laci SETELAH setoran diambil…"
                      disabled={closeMutation.isPending}
                    />
                  )}
                />
                <p className="text-xs text-[#64748B]">
                  Uang yang ditinggal di laci (misal modal kembalian untuk shift berikutnya).
                </p>
                {closeForm.formState.errors.uang_fisik_akhir ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {closeForm.formState.errors.uang_fisik_akhir.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="close-setoran">Setoran Tunai ke Pemilik (Rp)</Label>
                <Controller
                  control={closeForm.control}
                  name="setoran_tunai"
                  render={({ field }) => (
                    <RupiahInput
                      id="close-setoran"
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder="Uang tunai yang disetorkan ke pemilik…"
                      disabled={closeMutation.isPending}
                    />
                  )}
                />
                {closeForm.formState.errors.setoran_tunai ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {closeForm.formState.errors.setoran_tunai.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="close-alasan">Alasan Selisih (opsional)</Label>
                <Textarea
                  id="close-alasan"
                  placeholder="Isi jika sudah mengetahui penyebab kemungkinan selisih…"
                  disabled={closeMutation.isPending}
                  {...closeForm.register("alasan_selisih")}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={closeMutation.isPending}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={closeMutation.isPending}>
                  {closeMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Menutup Shift…
                    </>
                  ) : (
                    "Konfirmasi Tutup Shift"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#15803D]">
                <CheckCircle2 className="size-5" aria-hidden="true" />
                Laci #{closeResult.shift.id} Ditutup
              </DialogTitle>
              <DialogDescription>
                Berikut hasil perhitungan rekonsiliasi laci hari ini.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-4 space-y-2.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Modal Awal</span>
                <span className="font-medium">
                  {formatRupiah(closeResult.ringkasan.modal_awal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Penjualan Tunai</span>
                <span className="font-medium">
                  {formatRupiah(closeResult.ringkasan.penjualan_tunai)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Uang JNE Tunai</span>
                <span className="font-medium">
                  {formatRupiah(closeResult.ringkasan.jne_tunai)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Pengeluaran Laci</span>
                <span className="font-medium text-[#DC2626]">
                  -{formatRupiah(closeResult.ringkasan.pengeluaran_laci)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Setoran Tunai</span>
                <span className="font-medium">
                  {formatRupiah(closeResult.ringkasan.setoran_tunai)}
                </span>
              </div>
              <div className="border-t border-[#D4DFD8] pt-2.5 flex justify-between">
                <span className="font-medium text-[#334155]">Laci Seharusnya</span>
                <span className="font-bold text-[#0F172A]">
                  {formatRupiah(closeResult.ringkasan.laci_seharusnya)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-medium text-[#334155]">Uang Fisik Akhir</span>
                <span className="font-bold text-[#0F172A]">
                  {formatRupiah(closeResult.ringkasan.uang_fisik_akhir)}
                </span>
              </div>
              <div className="border-t border-[#D4DFD8] pt-2.5 flex justify-between items-center">
                <span className="font-semibold text-[#0F172A]">Selisih Laci</span>
                <span
                  className={cn(
                    "text-lg font-extrabold",
                    selisih < 0 ? "text-[#DC2626]" : "text-[#15803D]"
                  )}
                >
                  {selisih === 0 ? "Rp0 (Pas)" : formatRupiahSigned(selisih)}
                </span>
              </div>
            </div>

            {perluAlasan ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-start gap-2.5 text-amber-950">
                  <AlertTriangle className="size-5 shrink-0 text-[#D97706] mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold">Wajib Lengkapi Alasan Selisih</p>
                    <p className="text-xs opacity-90">
                      Terdapat selisih laci {formatRupiahSigned(selisih)}. Jelaskan penyebabnya sebelum menyelesaikan sesi.
                    </p>
                  </div>
                </div>
                <form
                  onSubmit={alasanForm.handleSubmit((values) => alasanMutation.mutate(values))}
                  className="space-y-3"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="final-alasan">Alasan Selisih (minimal 3 karakter)</Label>
                    <Textarea
                      id="final-alasan"
                      placeholder="Contoh: Salah memberi kembalian kepada pelanggan…"
                      disabled={alasanMutation.isPending}
                      {...alasanForm.register("alasan_selisih")}
                    />
                    {alasanForm.formState.errors.alasan_selisih ? (
                      <p className="text-xs font-medium text-[#DC2626]" role="alert">
                        {alasanForm.formState.errors.alasan_selisih.message}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={alasanMutation.isPending}
                  >
                    {alasanMutation.isPending ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        Menyimpan Alasan…
                      </>
                    ) : (
                      "Simpan Alasan Selisih"
                    )}
                  </Button>
                </form>
              </div>
            ) : (
              <Alert variant="positive">
                <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
                <div>
                  <AlertTitle>Rekonsiliasi Selesai</AlertTitle>
                  <AlertDescription>
                    {alasanSaved
                      ? "Alasan selisih telah tersimpan di catatan shift."
                      : "Data shift telah dikunci dan masuk ke laporan harian."}
                  </AlertDescription>
                </div>
              </Alert>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant={perluAlasan ? "outline" : "default"}
                onClick={handleDone}
                className="w-full sm:w-auto"
              >
                {perluAlasan ? "Tutup (Lengkapi Nanti di Riwayat)" : "Selesai"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
