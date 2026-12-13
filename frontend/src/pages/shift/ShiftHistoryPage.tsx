import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { AlertTriangle, History, Loader2, MessageSquarePlus } from "lucide-react";
import { listShiftsApi, setShiftAlasanApi } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate, formatRupiah, formatRupiahSigned, formatTime } from "@/lib/format";
import { LOKASI_LABELS, SHIFT_STATUS_LABELS, type ShiftOut } from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";

const alasanSchema = z.object({
  alasan_selisih: z
    .string()
    .trim()
    .min(3, "Alasan selisih minimal 3 karakter")
    .max(500, "Maksimal 500 karakter"),
});

type AlasanValues = z.infer<typeof alasanSchema>;

export function ShiftHistoryPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [alasanTarget, setAlasanTarget] = useState<ShiftOut | null>(null);

  const shiftsQuery = useQuery({
    queryKey: ["shifts", "mine", user?.id],
    queryFn: () =>
      listShiftsApi({
        user_id: user?.role === "admin" ? user.id : undefined,
        limit: 100,
      }),
    enabled: Boolean(user),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AlasanValues>({
    resolver: zodResolver(alasanSchema),
    defaultValues: { alasan_selisih: "" },
  });

  const alasanMutation = useMutation({
    mutationFn: ({ id, alasan_selisih }: { id: number; alasan_selisih: string }) =>
      setShiftAlasanApi(id, { alasan_selisih }),
    onSuccess: () => {
      toast.success("Alasan selisih berhasil disimpan");
      setAlasanTarget(null);
      reset({ alasan_selisih: "" });
      void queryClient.invalidateQueries({ queryKey: ["shifts"] });
    },
  });

  const shifts = shiftsQuery.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Riwayat Shift Saya"
        description="Daftar seluruh shift yang pernah Anda buka beserta status setoran dan selisih laci."
      />

      <Card>
        <CardContent className="pt-5">
          {shiftsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : shifts.length === 0 ? (
            <EmptyState
              icon={<History className="size-5" aria-hidden="true" />}
              title="Belum ada riwayat shift"
              description="Shift yang Anda buka akan tampil di halaman ini."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shift & Tanggal</TableHead>
                  <TableHead>Lokasi</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Modal Awal</TableHead>
                  <TableHead className="text-right">Setoran Tunai</TableHead>
                  <TableHead className="text-right">Selisih</TableHead>
                  <TableHead>Alasan Selisih</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shifts.map((shift) => {
                  const needsReason =
                    shift.status === "tutup" &&
                    (shift.selisih ?? 0) !== 0 &&
                    !shift.alasan_selisih;
                  const selisih = shift.selisih;
                  return (
                    <TableRow key={shift.id}>
                      <TableCell>
                        <p className="font-semibold text-[#0F172A]">#{shift.id}</p>
                        <p className="text-xs text-[#64748B]">
                          {formatDate(shift.tanggal)} · {formatTime(shift.dibuka_at)}
                          {shift.ditutup_at ? ` – ${formatTime(shift.ditutup_at)}` : ""}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{LOKASI_LABELS[shift.lokasi]}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={shift.status === "buka" ? "default" : "secondary"}>
                          {SHIFT_STATUS_LABELS[shift.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatRupiah(shift.modal_awal)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatRupiah(shift.setoran_tunai)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-bold tabular-nums",
                          selisih === null
                            ? "text-[#94A3B8]"
                            : selisih < 0
                              ? "text-[#DC2626]"
                              : "text-[#15803D]"
                        )}
                      >
                        {selisih === null
                          ? "-"
                          : selisih === 0
                            ? "Rp0"
                            : formatRupiahSigned(selisih)}
                      </TableCell>
                      <TableCell className="max-w-xs">
                        {needsReason ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-amber-300 bg-amber-50 text-[#D97706] hover:bg-amber-100"
                            onClick={() => {
                              reset({ alasan_selisih: "" });
                              setAlasanTarget(shift);
                            }}
                          >
                            <AlertTriangle className="size-3.5" aria-hidden="true" />
                            Lengkapi Alasan
                          </Button>
                        ) : shift.alasan_selisih ? (
                          <p className="text-xs text-[#334155] break-words">
                            {shift.alasan_selisih}
                          </p>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(alasanTarget)}
        onOpenChange={(open) => {
          if (!open) setAlasanTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquarePlus className="size-5 text-[#D97706]" aria-hidden="true" />
              Lengkapi Alasan Selisih Shift #{alasanTarget?.id}
            </DialogTitle>
            <DialogDescription>
              Selisih laci tercatat sebesar{" "}
              <strong
                className={
                  (alasanTarget?.selisih ?? 0) < 0 ? "text-[#DC2626]" : "text-[#15803D]"
                }
              >
                {formatRupiahSigned(alasanTarget?.selisih)}
              </strong>
              . Tuliskan penjelasan penyebab selisih ini.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit((values) => {
              if (!alasanTarget) return;
              alasanMutation.mutate({
                id: alasanTarget.id,
                alasan_selisih: values.alasan_selisih,
              });
            })}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="history-alasan">Alasan Selisih (minimal 3 karakter)</Label>
              <Textarea
                id="history-alasan"
                placeholder="Contoh: Ada uang kembalian kurang Rp5.000 saat jam ramai…"
                disabled={alasanMutation.isPending}
                {...register("alasan_selisih")}
              />
              {errors.alasan_selisih ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {errors.alasan_selisih.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAlasanTarget(null)}
                disabled={alasanMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={alasanMutation.isPending}>
                {alasanMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan…
                  </>
                ) : (
                  "Simpan Alasan"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
