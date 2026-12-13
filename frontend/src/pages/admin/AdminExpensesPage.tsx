import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Ban, Loader2, Plus, Wallet } from "lucide-react";
import { createExpenseApi, listExpensesApi, listShiftsApi, voidExpenseApi } from "@/lib/api";
import { useUsersMap } from "@/hooks/useLookupMaps";
import { formatDate, formatRupiah, todayISODate } from "@/lib/format";
import {
  ALL_EXPENSE_KATEGORI,
  EXPENSE_KATEGORI_LABELS,
  LINI_LABELS,
  SUMBER_DANA_LABELS,
  type ExpenseKategori,
  type ExpenseOut,
  type Lini,
  type SumberDana,
} from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { PageHeader } from "@/components/shared/PageHeader";
import { RupiahInput } from "@/components/shared/RupiahInput";
import { VoidModal } from "@/components/shared/VoidModal";
import { EmptyState } from "@/components/shared/EmptyState";

const kasExpenseSchema = z.object({
  kategori: z.enum(["es_batu", "galon", "bahan_baku", "operasional", "gaji", "tak_terduga"]),
  lini: z.enum(["fnb", "ekspedisi", "umum"]),
  nominal: z
    .number({ error: "Nominal wajib diisi" })
    .int("Harus bilangan bulat")
    .gt(0, "Nominal harus lebih dari Rp0"),
  tanggal: z.string().min(1, "Tanggal wajib diisi"),
  keterangan: z.string().max(500, "Maksimal 500 karakter").optional(),
});

type KasExpenseValues = z.infer<typeof kasExpenseSchema>;

const LINI_LIST: Lini[] = ["fnb", "ekspedisi", "umum"];

export function AdminExpensesPage() {
  const queryClient = useQueryClient();
  const { map: usersMap } = useUsersMap(true);

  const [mulai, setMulai] = useState("");
  const [selesai, setSelesai] = useState("");
  const [kategoriFilter, setKategoriFilter] = useState<"all" | ExpenseKategori>("all");
  const [sumberFilter, setSumberFilter] = useState<"all" | SumberDana>("all");
  const [showVoid, setShowVoid] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<ExpenseOut | null>(null);

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<KasExpenseValues>({
    resolver: zodResolver(kasExpenseSchema),
    defaultValues: {
      kategori: "operasional",
      lini: "fnb",
      nominal: undefined as unknown as number,
      tanggal: todayISODate(),
      keterangan: "",
    },
  });

  const openShiftsQuery = useQuery({
    queryKey: ["shifts", "open-ids"],
    queryFn: () => listShiftsApi({ status: "buka", limit: 200 }),
  });

  const openShiftIds = new Set((openShiftsQuery.data ?? []).map((s) => s.id));

  const expensesQuery = useQuery({
    queryKey: [
      "expenses",
      "admin",
      { mulai, selesai, kategoriFilter, sumberFilter, showVoid },
    ],
    queryFn: () =>
      listExpensesApi({
        mulai: mulai || undefined,
        selesai: selesai || undefined,
        kategori: kategoriFilter === "all" ? undefined : kategoriFilter,
        sumber_dana: sumberFilter === "all" ? undefined : sumberFilter,
        termasuk_void: showVoid,
        limit: 200,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (values: KasExpenseValues) =>
      createExpenseApi({
        kategori: values.kategori,
        lini: values.lini,
        nominal: values.nominal,
        sumber_dana: "kas_utama",
        tanggal: values.tanggal,
        keterangan: values.keterangan?.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(
        `Pengeluaran kas utama (${EXPENSE_KATEGORI_LABELS[created.kategori]}) ${formatRupiah(created.nominal)} dicatat`
      );
      setCreateOpen(false);
      reset({
        kategori: "operasional",
        lini: "fnb",
        nominal: undefined as unknown as number,
        tanggal: todayISODate(),
        keterangan: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, alasan }: { id: number; alasan: string }) =>
      voidExpenseApi(id, { alasan }),
    onSuccess: () => {
      toast.success("Pengeluaran berhasil di-void");
      setVoidTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });

  const rows = expensesQuery.data ?? [];
  const totalAktif = rows
    .filter((r) => r.status === "aktif")
    .reduce((acc, r) => acc + r.nominal, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengeluaran"
        description="Kelola seluruh pengeluaran laci shift dan catat pengeluaran kas utama (termasuk gaji)."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah Pengeluaran Kas Utama
          </Button>
        }
      />

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <Label htmlFor="f-exp-mulai">Mulai</Label>
              <Input
                id="f-exp-mulai"
                type="date"
                value={mulai}
                onChange={(e) => setMulai(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-exp-selesai">Selesai</Label>
              <Input
                id="f-exp-selesai"
                type="date"
                value={selesai}
                onChange={(e) => setSelesai(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-exp-kat">Kategori</Label>
              <Select
                value={kategoriFilter}
                onValueChange={(v) => setKategoriFilter(v as "all" | ExpenseKategori)}
              >
                <SelectTrigger id="f-exp-kat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kategori</SelectItem>
                  {ALL_EXPENSE_KATEGORI.map((kat) => (
                    <SelectItem key={kat} value={kat}>
                      {EXPENSE_KATEGORI_LABELS[kat]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-exp-sumber">Sumber Dana</Label>
              <Select
                value={sumberFilter}
                onValueChange={(v) => setSumberFilter(v as "all" | SumberDana)}
              >
                <SelectTrigger id="f-exp-sumber">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Sumber</SelectItem>
                  <SelectItem value="kas_utama">Kas Utama</SelectItem>
                  <SelectItem value="laci">Laci Shift</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setMulai("");
                  setSelesai("");
                  setKategoriFilter("all");
                  setSumberFilter("all");
                }}
              >
                Reset Filter
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4EAE6] pt-3">
            <div className="flex items-center gap-2">
              <Switch
                id="admin-exp-show-void"
                checked={showVoid}
                onCheckedChange={setShowVoid}
              />
              <Label htmlFor="admin-exp-show-void" className="text-xs text-[#475569] cursor-pointer">
                Tampilkan yang sudah di-void
              </Label>
            </div>
            <p className="text-sm text-[#475569] tabular-nums">
              Total aktif ditampilkan:{" "}
              <strong className="text-[#DC2626]">{formatRupiah(totalAktif)}</strong>
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="pt-5">
          {expensesQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Wallet className="size-5" aria-hidden="true" />}
              title="Belum ada pengeluaran"
              description="Catat pengeluaran dari kas utama atau tunggu input belanja laci dari shift."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Kategori & Keterangan</TableHead>
                  <TableHead>Lini</TableHead>
                  <TableHead>Sumber Dana</TableHead>
                  <TableHead>Dicatat Oleh</TableHead>
                  <TableHead className="text-right">Nominal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const isVoid = row.status === "void";
                  const isLockedByClosedShift =
                    row.shift_id !== null && !openShiftIds.has(row.shift_id);
                  const creator = usersMap.get(row.created_by)?.nama ?? `User #${row.created_by}`;
                  return (
                    <TableRow key={row.id} className={cn(isVoid && "bg-red-50/40 text-[#64748B]")}>
                      <TableCell className="whitespace-nowrap">
                        <p className="font-medium">{formatDate(row.tanggal)}</p>
                        {row.shift_id ? (
                          <p className="text-xs text-[#64748B]">Shift #{row.shift_id}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="max-w-xs">
                        <p className={cn("font-semibold", isVoid && "line-through")}>
                          {EXPENSE_KATEGORI_LABELS[row.kategori]}
                        </p>
                        {row.keterangan ? (
                          <p className="text-xs text-[#64748B] break-words">{row.keterangan}</p>
                        ) : null}
                        {isVoid && row.void_reason ? (
                          <p className="mt-0.5 text-xs text-[#DC2626]">
                            Alasan void: {row.void_reason}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{LINI_LABELS[row.lini]}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={row.sumber_dana === "kas_utama" ? "default" : "outline"}>
                          {SUMBER_DANA_LABELS[row.sumber_dana]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-[#475569]">{creator}</TableCell>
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
                        {!isVoid && !isLockedByClosedShift ? (
                          <Button
                            size="sm"
                            variant="destructive-outline"
                            onClick={() => setVoidTarget(row)}
                          >
                            <Ban className="size-3.5" aria-hidden="true" />
                            Void
                          </Button>
                        ) : (
                          <span
                            className="text-xs text-[#94A3B8]"
                            title={isLockedByClosedShift ? "Shift sudah ditutup" : undefined}
                          >
                            {isLockedByClosedShift && !isVoid ? "Terkunci" : "-"}
                          </span>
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

      {/* Create Kas Utama Expense Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Pengeluaran Kas Utama</DialogTitle>
            <DialogDescription>
              Pengeluaran dibayar langsung dari kas utama pemilik (mendukung kategori Gaji).
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit((values) => createMutation.mutate(values))}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="kas-exp-kat">Kategori</Label>
                <Controller
                  control={control}
                  name="kategori"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(v) => {
                        field.onChange(v);
                        if (v === "gaji") {
                          setValue("lini", "umum");
                        }
                      }}
                      disabled={createMutation.isPending}
                    >
                      <SelectTrigger id="kas-exp-kat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ALL_EXPENSE_KATEGORI.map((kat) => (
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
                <Label htmlFor="kas-exp-lini">Lini Usaha</Label>
                <Controller
                  control={control}
                  name="lini"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={createMutation.isPending}
                    >
                      <SelectTrigger id="kas-exp-lini">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LINI_LIST.map((l) => (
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
                <Label htmlFor="kas-exp-nominal">Nominal (Rp)</Label>
                <Controller
                  control={control}
                  name="nominal"
                  render={({ field }) => (
                    <RupiahInput
                      id="kas-exp-nominal"
                      value={field.value}
                      onValueChange={field.onChange}
                      allowZero={false}
                      placeholder="Contoh: 1.500.000…"
                      disabled={createMutation.isPending}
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
                <Label htmlFor="kas-exp-tgl">Tanggal</Label>
                <Input
                  id="kas-exp-tgl"
                  type="date"
                  disabled={createMutation.isPending}
                  {...register("tanggal")}
                />
                {errors.tanggal ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.tanggal.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="kas-exp-ket">Keterangan (opsional)</Label>
              <Input
                id="kas-exp-ket"
                placeholder="Contoh: Gaji karyawan bulan November…"
                disabled={createMutation.isPending}
                {...register("keterangan")}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={createMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan…
                  </>
                ) : (
                  "Simpan Pengeluaran"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <VoidModal
        open={Boolean(voidTarget)}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        title="Void Pengeluaran"
        itemSummary={
          voidTarget
            ? `${EXPENSE_KATEGORI_LABELS[voidTarget.kategori]} (${SUMBER_DANA_LABELS[voidTarget.sumber_dana]}) — ${formatRupiah(voidTarget.nominal)}`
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
