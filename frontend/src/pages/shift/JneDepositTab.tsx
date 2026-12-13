import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Ban, Loader2, Package, Plus } from "lucide-react";
import { createDepositApi, listDepositsApi, voidDepositApi } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import {
  DEPOSIT_METODE_LABELS,
  type DepositMetode,
  type DepositOut,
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

const jneDepositSchema = z.object({
  metode: z.enum(["cash", "qris"]),
  nominal: z
    .number({ error: "Nominal wajib diisi" })
    .int("Nominal harus bilangan bulat")
    .gt(0, "Nominal harus lebih dari Rp0"),
  kaitkan_shift: z.boolean(),
});

type JneDepositValues = z.infer<typeof jneDepositSchema>;

const METODE_OPTIONS: Array<{ value: DepositMetode; title: string; hint: string }> = [
  { value: "cash", title: "Tunai (Masuk Laci)", hint: "Wajib terikat ke shift aktif" },
  { value: "qris", title: "QRIS", hint: "Langsung ke rekening / kas utama" },
];

export function JneDepositTab({ shift }: { shift: ShiftOut }) {
  const queryClient = useQueryClient();
  const [showVoid, setShowVoid] = useState(false);
  const [voidTarget, setVoidTarget] = useState<DepositOut | null>(null);
  const isShiftOpen = shift.status === "buka";

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<JneDepositValues>({
    resolver: zodResolver(jneDepositSchema),
    defaultValues: {
      metode: "cash",
      nominal: undefined as unknown as number,
      kaitkan_shift: true,
    },
  });

  const selectedMetode = watch("metode");

  const listQuery = useQuery({
    queryKey: ["shift", shift.id, "jne-deposits", { termasuk_void: showVoid }],
    queryFn: () =>
      listDepositsApi({
        mulai: shift.tanggal,
        selesai: shift.tanggal,
        termasuk_void: showVoid,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (values: JneDepositValues) =>
      createDepositApi({
        metode: values.metode,
        nominal: values.nominal,
        shift_id:
          values.metode === "cash"
            ? shift.id
            : values.kaitkan_shift
              ? shift.id
              : undefined,
      }),
    onSuccess: (created) => {
      toast.success(
        `Uang JNE (${DEPOSIT_METODE_LABELS[created.metode]}) ${formatRupiah(created.nominal)} dicatat`
      );
      reset({
        metode: created.metode,
        nominal: undefined as unknown as number,
        kaitkan_shift: true,
      });
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, alasan }: { id: number; alasan: string }) =>
      voidDepositApi(id, { alasan }),
    onSuccess: () => {
      toast.success("Uang JNE masuk berhasil di-void");
      setVoidTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
    },
  });

  const rows = listQuery.data ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Catat Uang Ekspedisi JNE Masuk</CardTitle>
          <p className="text-xs text-[#64748B]">
            Komisi toko dihitung dan disimpan otomatis sebagai snapshot sesuai pengaturan saat ini.
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => createMutation.mutate(values))}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label>Metode Terima</Label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {METODE_OPTIONS.map((opt) => {
                  const active = selectedMetode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setValue("metode", opt.value, { shouldValidate: true })}
                      className={cn(
                        "flex min-h-14 flex-col justify-center rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]",
                        active
                          ? "border-[#1B4332] bg-[#E8F5EE]/70 text-[#1B4332]"
                          : "border-[#E4EAE6] bg-white text-[#334155] hover:bg-[#F8FAF9]"
                      )}
                    >
                      <span className="text-sm font-semibold">{opt.title}</span>
                      <span className="text-xs text-[#64748B]">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedMetode === "qris" ? (
              <div className="flex items-center gap-2.5 rounded-lg border border-[#E4EAE6] bg-[#F8FAF9] px-3.5 py-2.5">
                <Controller
                  control={control}
                  name="kaitkan_shift"
                  render={({ field }) => (
                    <Switch
                      id="jne-kaitkan-shift"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
                <Label htmlFor="jne-kaitkan-shift" className="text-xs text-[#475569] cursor-pointer">
                  Kaitkan ke Shift #{shift.id} (opsional untuk QRIS, tidak menambah laci tunai)
                </Label>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="jne-nominal">Nominal Uang JNE (Rp)</Label>
              <Controller
                control={control}
                name="nominal"
                render={({ field }) => (
                  <RupiahInput
                    id="jne-nominal"
                    value={field.value}
                    onValueChange={field.onChange}
                    allowZero={false}
                    placeholder="Contoh: 50.000…"
                    disabled={!isShiftOpen || createMutation.isPending}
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
              disabled={!isShiftOpen || createMutation.isPending}
            >
              {createMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Menyimpan…
                </>
              ) : (
                <>
                  <Plus className="size-4" aria-hidden="true" />
                  Simpan Uang JNE
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Riwayat Uang JNE Hari Ini</CardTitle>
          <div className="flex items-center gap-2">
            <Switch
              id="jne-show-void"
              checked={showVoid}
              onCheckedChange={setShowVoid}
            />
            <Label htmlFor="jne-show-void" className="text-xs text-[#475569] cursor-pointer">
              Tampilkan Void
            </Label>
          </div>
        </CardHeader>
        <CardContent>
          {listQuery.isLoading ? (
            <Skeleton className="h-28 w-full" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Package className="size-5" aria-hidden="true" />}
              title="Belum ada uang JNE tercatat"
              description="Catat setiap penerimaan uang kirim paket JNE (tunai atau QRIS)."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metode</TableHead>
                  <TableHead>Shift</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead className="text-right">Komisi</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const isVoid = row.status === "void";
                  const canVoid =
                    !isVoid &&
                    (row.shift_id === null || (row.shift_id === shift.id && isShiftOpen));
                  return (
                    <TableRow key={row.id} className={cn(isVoid && "bg-red-50/35 text-[#64748B]")}>
                      <TableCell>
                        <Badge variant="outline">
                          {row.metode === "cash" ? "Tunai" : "QRIS"}
                        </Badge>
                        <p className="mt-1 text-xs text-[#64748B]">
                          {formatDateTime(row.created_at)}
                        </p>
                        {isVoid && row.void_reason ? (
                          <p className="mt-0.5 text-xs text-[#DC2626]">
                            Alasan: {row.void_reason}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-[#64748B]">
                        {row.shift_id ? `#${row.shift_id}` : "-"}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          isVoid && "line-through text-[#64748B]"
                        )}
                      >
                        {formatRupiah(row.nominal)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-[#15803D] tabular-nums">
                        {formatRupiah(row.komisi)} ({row.komisi_persen}%)
                      </TableCell>
                      <TableCell>
                        <Badge variant={isVoid ? "destructive" : "positive"}>
                          {isVoid ? "Void" : "Aktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {canVoid ? (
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
        title="Void Uang JNE Masuk"
        itemSummary={
          voidTarget
            ? `JNE ${voidTarget.metode === "cash" ? "Tunai" : "QRIS"} — ${formatRupiah(voidTarget.nominal)}`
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
