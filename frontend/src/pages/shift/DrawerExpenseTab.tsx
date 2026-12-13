import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Ban, Loader2, Plus, Wallet } from "lucide-react";
import { createExpenseApi, listExpensesApi, voidExpenseApi } from "@/lib/api";
import { formatDateTime, formatRupiah } from "@/lib/format";
import {
  EXPENSE_KATEGORI_LABELS,
  KARYAWAN_EXPENSE_KATEGORI,
  LINI_LABELS,
  type ExpenseOut,
  type Lini,
  type ShiftOut,
} from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const drawerExpenseSchema = z.object({
  kategori: z.enum(["es_batu", "galon", "bahan_baku", "operasional", "tak_terduga"]),
  lini: z.enum(["fnb", "ekspedisi", "umum"]),
  nominal: z
    .number({ error: "Nominal wajib diisi" })
    .int("Nominal harus bilangan bulat")
    .gt(0, "Nominal harus lebih dari Rp0"),
  keterangan: z.string().max(500, "Maksimal 500 karakter").optional(),
});

type DrawerExpenseValues = z.infer<typeof drawerExpenseSchema>;

const LINI_OPTIONS: Lini[] = ["fnb", "ekspedisi", "umum"];

export function DrawerExpenseTab({ shift }: { shift: ShiftOut }) {
  const queryClient = useQueryClient();
  const [showVoid, setShowVoid] = useState(false);
  const [voidTarget, setVoidTarget] = useState<ExpenseOut | null>(null);
  const isShiftOpen = shift.status === "buka";

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DrawerExpenseValues>({
    resolver: zodResolver(drawerExpenseSchema),
    defaultValues: {
      kategori: "es_batu",
      lini: "fnb",
      nominal: undefined as unknown as number,
      keterangan: "",
    },
  });

  const listQuery = useQuery({
    queryKey: ["shift", shift.id, "expenses", { termasuk_void: showVoid }],
    queryFn: () =>
      listExpensesApi({
        shift_id: shift.id,
        sumber_dana: "laci",
        termasuk_void: showVoid,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (values: DrawerExpenseValues) =>
      createExpenseApi({
        kategori: values.kategori,
        lini: values.lini,
        nominal: values.nominal,
        sumber_dana: "laci",
        shift_id: shift.id,
        keterangan: values.keterangan?.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(
        `Belanja laci (${EXPENSE_KATEGORI_LABELS[created.kategori]}) ${formatRupiah(created.nominal)} dicatat`
      );
      reset({
        kategori: created.kategori as DrawerExpenseValues["kategori"],
        lini: created.lini,
        nominal: undefined as unknown as number,
        keterangan: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, alasan }: { id: number; alasan: string }) =>
      voidExpenseApi(id, { alasan }),
    onSuccess: () => {
      toast.success("Belanja laci berhasil di-void");
      setVoidTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
    },
  });

  const rows = listQuery.data ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Catat Belanja dari Laci</CardTitle>
          <p className="text-xs text-[#64748B]">
            Otomatis memakai sumber dana <span className="font-semibold">Laci Shift #{shift.id}</span> (mengurangi kas laci saat tutup shift).
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => createMutation.mutate(values))}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-kategori">Kategori</Label>
                <Controller
                  control={control}
                  name="kategori"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={!isShiftOpen || createMutation.isPending}
                    >
                      <SelectTrigger id="exp-kategori">
                        <SelectValue placeholder="Pilih kategori…" />
                      </SelectTrigger>
                      <SelectContent>
                        {KARYAWAN_EXPENSE_KATEGORI.map((kat) => (
                          <SelectItem key={kat} value={kat}>
                            {EXPENSE_KATEGORI_LABELS[kat]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-lini">Lini Usaha</Label>
                <Controller
                  control={control}
                  name="lini"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={!isShiftOpen || createMutation.isPending}
                    >
                      <SelectTrigger id="exp-lini">
                        <SelectValue placeholder="Pilih lini…" />
                      </SelectTrigger>
                      <SelectContent>
                        {LINI_OPTIONS.map((l) => (
                          <SelectItem key={l} value={l}>
                            {LINI_LABELS[l]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-nominal">Nominal (Rp)</Label>
                <Controller
                  control={control}
                  name="nominal"
                  render={({ field }) => (
                    <RupiahInput
                      id="exp-nominal"
                      value={field.value}
                      onValueChange={field.onChange}
                      allowZero={false}
                      placeholder="Contoh: 15.000…"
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

              <div className="space-y-1.5">
                <Label htmlFor="exp-ket">Keterangan (opsional)</Label>
                <Input
                  id="exp-ket"
                  placeholder="Contoh: Beli es batu kristal 2 pack…"
                  disabled={!isShiftOpen || createMutation.isPending}
                  {...register("keterangan")}
                />
              </div>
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
                  Simpan Belanja Laci
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Riwayat Belanja Laci Shift Ini</CardTitle>
          <div className="flex items-center gap-2">
            <Switch
              id="exp-show-void"
              checked={showVoid}
              onCheckedChange={setShowVoid}
            />
            <Label htmlFor="exp-show-void" className="text-xs text-[#475569] cursor-pointer">
              Tampilkan Void
            </Label>
          </div>
        </CardHeader>
        <CardContent>
          {listQuery.isLoading ? (
            <Skeleton className="h-28 w-full" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Wallet className="size-5" aria-hidden="true" />}
              title="Belum ada belanja dari laci"
              description="Catat pengeluaran operasional seperti es batu, galon, atau bahan baku yang dibayar dari laci."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kategori & Keterangan</TableHead>
                  <TableHead>Lini</TableHead>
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
                        <p className={cn("font-medium", isVoid && "line-through")}>
                          {EXPENSE_KATEGORI_LABELS[row.kategori]}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {row.keterangan || formatDateTime(row.created_at)}
                        </p>
                        {isVoid && row.void_reason ? (
                          <p className="mt-0.5 text-xs text-[#DC2626]">
                            Alasan: {row.void_reason}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{LINI_LABELS[row.lini]}</Badge>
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
        title="Void Belanja Laci"
        itemSummary={
          voidTarget
            ? `${EXPENSE_KATEGORI_LABELS[voidTarget.kategori]} — ${formatRupiah(voidTarget.nominal)}${voidTarget.keterangan ? ` (${voidTarget.keterangan})` : ""}`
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
