import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Ban, CreditCard, Loader2, Plus } from "lucide-react";
import { addNoncashApi, listNoncashApi, voidNoncashApi } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import {
  NONCASH_METODE_LABELS,
  type NoncashMetode,
  type NoncashOut,
  type ShiftOut,
} from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RupiahInput } from "@/components/shared/RupiahInput";
import { VoidModal } from "@/components/shared/VoidModal";
import { EmptyState } from "@/components/shared/EmptyState";

const noncashSchema = z.object({
  metode: z.enum(["qris", "gofood", "grabfood"]),
  nominal: z
    .number({ error: "Nominal wajib diisi" })
    .int("Nominal harus bilangan bulat")
    .gt(0, "Nominal harus lebih dari Rp0"),
});

type NoncashFormValues = z.infer<typeof noncashSchema>;

const METODE_LIST: NoncashMetode[] = ["qris", "gofood", "grabfood"];

export function NoncashTab({ shift }: { shift: ShiftOut }) {
  const queryClient = useQueryClient();
  const [showVoid, setShowVoid] = useState(false);
  const [voidTarget, setVoidTarget] = useState<NoncashOut | null>(null);
  const isShiftOpen = shift.status === "buka";

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<NoncashFormValues>({
    resolver: zodResolver(noncashSchema),
    defaultValues: {
      metode: "qris",
      nominal: undefined as unknown as number,
    },
  });

  const selectedMetode = watch("metode");

  const listQuery = useQuery({
    queryKey: ["shift", shift.id, "noncash", { termasuk_void: showVoid }],
    queryFn: () => listNoncashApi(shift.id, showVoid),
  });

  const addMutation = useMutation({
    mutationFn: (values: NoncashFormValues) => addNoncashApi(shift.id, values),
    onSuccess: (created) => {
      toast.success(
        `Nontunai ${NONCASH_METODE_LABELS[created.metode]} ${formatRupiah(created.nominal)} dicatat`
      );
      reset({ metode: created.metode, nominal: undefined as unknown as number });
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, alasan }: { id: number; alasan: string }) =>
      voidNoncashApi(id, { alasan }),
    onSuccess: () => {
      toast.success("Pembayaran nontunai berhasil di-void");
      setVoidTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
    },
  });

  const rows = listQuery.data ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Penyesuaian Nontunai</CardTitle>
          <p className="text-xs text-[#64748B]">
            Penjualan yang dibayar QRIS/GoFood/GrabFood <strong>sudah otomatis</strong> tercatat dari pilihan
            cara bayar di tab Tally. Pakai form ini hanya untuk uang nontunai di luar itu, misalnya selisih
            pencairan GoFood/GrabFood dengan harga menu.
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => addMutation.mutate(values))}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label>Metode Pembayaran</Label>
              <div className="grid grid-cols-3 gap-2">
                {METODE_LIST.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setValue("metode", m, { shouldValidate: true })}
                    className={cn(
                      "min-h-11 rounded-xl border text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]",
                      selectedMetode === m
                        ? "border-[#1B4332] bg-[#E8F5EE] text-[#1B4332]"
                        : "border-[#E4EAE6] bg-white text-[#475569] hover:bg-[#F8FAF9]"
                    )}
                  >
                    {NONCASH_METODE_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="noncash-nominal">Nominal (Rp)</Label>
              <Controller
                control={control}
                name="nominal"
                render={({ field }) => (
                  <RupiahInput
                    id="noncash-nominal"
                    value={field.value}
                    onValueChange={field.onChange}
                    allowZero={false}
                    placeholder="Contoh: 35.000…"
                    disabled={!isShiftOpen || addMutation.isPending}
                  />
                )}
              />
              {errors.nominal ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {errors.nominal.message}
                </p>
              ) : null}
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto"
              disabled={!isShiftOpen || addMutation.isPending}
            >
              {addMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Menyimpan…
                </>
              ) : (
                <>
                  <Plus className="size-4" aria-hidden="true" />
                  Simpan Nontunai
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Riwayat Penyesuaian Nontunai</CardTitle>
          <div className="flex items-center gap-2">
            <Switch
              id="noncash-show-void"
              checked={showVoid}
              onCheckedChange={setShowVoid}
            />
            <Label htmlFor="noncash-show-void" className="text-xs text-[#475569] cursor-pointer">
              Tampilkan Void
            </Label>
          </div>
        </CardHeader>
        <CardContent>
          {listQuery.isLoading ? (
            <Skeleton className="h-28 w-full" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="size-5" aria-hidden="true" />}
              title="Belum ada penyesuaian nontunai"
              description="Biasanya kosong; nontunai dari penjualan sudah otomatis tercatat."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metode</TableHead>
                  <TableHead>Waktu</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const isVoid = row.status === "void";
                  return (
                    <TableRow key={row.id} className={cn(isVoid && "bg-red-50/35 text-[#64748B]")}>
                      <TableCell>
                        <Badge variant="outline">{NONCASH_METODE_LABELS[row.metode]}</Badge>
                        {isVoid && row.void_reason ? (
                          <p className="mt-1 text-xs text-[#DC2626]">
                            Alasan: {row.void_reason}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-[#64748B]">
                        {formatDateTime(row.created_at)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          isVoid && "line-through text-[#64748B]"
                        )}
                      >
                        {formatRupiah(row.nominal)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={isVoid ? "destructive" : "positive"}>
                          {isVoid ? "Void" : "Aktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {!isVoid && isShiftOpen ? (
                          <Button
                            variant="destructive-outline"
                            size="sm"
                            onClick={() => setVoidTarget(row)}
                          >
                            <Ban className="size-3.5" aria-hidden="true" />
                            Void
                          </Button>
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

      <VoidModal
        open={Boolean(voidTarget)}
        onOpenChange={(open) => {
          if (!open) setVoidTarget(null);
        }}
        title="Void Pembayaran Nontunai"
        itemSummary={
          voidTarget
            ? `${NONCASH_METODE_LABELS[voidTarget.metode]} — ${formatRupiah(voidTarget.nominal)}`
            : undefined
        }
        isPending={voidMutation.isPending}
        onConfirm={async (alasan) => {
          if (!voidTarget) return;
          await voidMutation.mutateAsync({ id: voidTarget.id, alasan });
        }}
      />
    </div>
  );
}
