import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { AlertTriangle, CupSoda, Loader2, PackagePlus, Plus } from "lucide-react";
import {
  createCupMovementApi,
  createCupTypeApi,
  getCupStockApi,
  listCupMovementsApi,
} from "@/lib/api";
import { useCupTypesMap, useUsersMap } from "@/hooks/useLookupMaps";
import { formatDate, formatNumber, todayISODate } from "@/lib/format";
import { CUP_MOVEMENT_LABELS } from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { EmptyState } from "@/components/shared/EmptyState";

const cupTypeSchema = z.object({
  nama: z.string().trim().min(1, "Nama jenis cup wajib diisi").max(50, "Maksimal 50 karakter"),
});

const movementSchema = z
  .object({
    cup_type_id: z.string().min(1, "Pilih jenis cup"),
    jenis: z.enum(["stok_awal", "restok", "koreksi"]),
    qty_str: z
      .string()
      .trim()
      .min(1, "Qty wajib diisi")
      .refine((v) => /^-?\d+$/.test(v), "Qty harus berupa bilangan bulat"),
    tanggal: z.string().min(1, "Tanggal wajib diisi"),
    keterangan: z.string().max(300, "Maksimal 300 karakter").optional(),
  })
  .superRefine((val, ctx) => {
    const qty = Number.parseInt(val.qty_str, 10);
    if (Number.isNaN(qty)) return;
    if ((val.jenis === "stok_awal" || val.jenis === "restok") && qty <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["qty_str"],
        message: "Untuk stok awal/restok, qty harus lebih dari 0",
      });
    }
    if (val.jenis === "koreksi" && qty === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["qty_str"],
        message: "Qty koreksi tidak boleh 0 (boleh negatif untuk pengurangan opname)",
      });
    }
  });

type CupTypeValues = z.infer<typeof cupTypeSchema>;
type MovementValues = z.infer<typeof movementSchema>;

export function AdminCupsPage() {
  const queryClient = useQueryClient();
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [cupFilter, setCupFilter] = useState("all");

  const stockQuery = useQuery({
    queryKey: ["cups", "stock"],
    queryFn: getCupStockApi,
  });

  const { map: cupTypesMap } = useCupTypesMap();
  const { map: usersMap } = useUsersMap(true);

  const movementsQuery = useQuery({
    queryKey: ["cups", "movements", { cupFilter }],
    queryFn: () =>
      listCupMovementsApi({
        cup_type_id: cupFilter === "all" ? undefined : Number(cupFilter),
        limit: 150,
      }),
  });

  const typeForm = useForm<CupTypeValues>({
    resolver: zodResolver(cupTypeSchema),
    defaultValues: { nama: "" },
  });

  const movementForm = useForm<MovementValues>({
    resolver: zodResolver(movementSchema),
    defaultValues: {
      cup_type_id: "",
      jenis: "restok",
      qty_str: "",
      tanggal: todayISODate(),
      keterangan: "",
    },
  });

  const selectedJenis = movementForm.watch("jenis");

  const createTypeMutation = useMutation({
    mutationFn: (v: CupTypeValues) => createCupTypeApi(v),
    onSuccess: (created) => {
      toast.success(`Jenis cup "${created.nama}" ditambahkan`);
      typeForm.reset({ nama: "" });
      setTypeModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["cups"] });
    },
  });

  const createMoveMutation = useMutation({
    mutationFn: (v: MovementValues) =>
      createCupMovementApi({
        cup_type_id: Number(v.cup_type_id),
        jenis: v.jenis,
        qty: Number.parseInt(v.qty_str, 10),
        tanggal: v.tanggal,
        keterangan: v.keterangan?.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(
        `Mutasi ${CUP_MOVEMENT_LABELS[created.jenis]} (${created.qty > 0 ? `+${created.qty}` : created.qty}) dicatat`
      );
      movementForm.reset({
        cup_type_id: String(created.cup_type_id),
        jenis: created.jenis as MovementValues["jenis"],
        qty_str: "",
        tanggal: todayISODate(),
        keterangan: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["cups"] });
    },
  });

  const stocks = stockQuery.data ?? [];
  const movements = movementsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stok Cup"
        description="Pantau stok cup terkini, tambah jenis cup baru, dan catat stok awal, restok, atau koreksi opname."
        actions={
          <Button onClick={() => setTypeModalOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah Jenis Cup
          </Button>
        }
      />

      {/* Current Stock Cards */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Stok Terkini per Jenis Cup</CardTitle>
        </CardHeader>
        <CardContent>
          {stockQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : stocks.length === 0 ? (
            <EmptyState
              icon={<CupSoda className="size-5" aria-hidden="true" />}
              title="Belum ada jenis cup"
              description="Tambahkan jenis cup (misal: Cup 14oz, Cup 16oz, Cup 22oz)."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {stocks.map((item) => {
                const isCritical = item.stok <= 20;
                const isLow = item.stok > 20 && item.stok <= 50;
                return (
                  <div
                    key={item.cup_type_id}
                    className={cn(
                      "rounded-xl border p-4",
                      isCritical
                        ? "border-red-200 bg-red-50/50"
                        : isLow
                          ? "border-amber-200 bg-amber-50/50"
                          : "border-[#E4EAE6] bg-[#F8FAF9]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">
                        {item.nama}
                      </p>
                      {isCritical ? (
                        <Badge variant="destructive">
                          <AlertTriangle className="size-3" aria-hidden="true" />
                          Kritis
                        </Badge>
                      ) : isLow ? (
                        <Badge variant="warning">Menipis</Badge>
                      ) : (
                        <Badge variant="positive">Aman</Badge>
                      )}
                    </div>
                    <p
                      className={cn(
                        "mt-2 text-2xl font-extrabold tabular-nums",
                        isCritical
                          ? "text-[#DC2626]"
                          : isLow
                            ? "text-[#D97706]"
                            : "text-[#1B4332]"
                      )}
                    >
                      {formatNumber(item.stok)}{" "}
                      <span className="text-xs font-medium text-[#64748B]">pcs</span>
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Movement Form */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Catat Mutasi Stok Cup</CardTitle>
          <CardDescription>
            Pilih <strong>Stok Awal</strong>, <strong>Restok</strong> (qty &gt; 0), atau{" "}
            <strong>Koreksi</strong> (boleh negatif seperti <code className="font-mono">-5</code> untuk opname/cup rusak).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={movementForm.handleSubmit((v) => createMoveMutation.mutate(v))}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="mv-cup">Jenis Cup</Label>
                <Controller
                  control={movementForm.control}
                  name="cup_type_id"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={stocks.length === 0 || createMoveMutation.isPending}
                    >
                      <SelectTrigger id="mv-cup">
                        <SelectValue placeholder="Pilih jenis cup…" />
                      </SelectTrigger>
                      <SelectContent>
                        {stocks.map((s) => (
                          <SelectItem key={s.cup_type_id} value={String(s.cup_type_id)}>
                            {s.nama} ({formatNumber(s.stok)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {movementForm.formState.errors.cup_type_id ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {movementForm.formState.errors.cup_type_id.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mv-jenis">Jenis Mutasi</Label>
                <Controller
                  control={movementForm.control}
                  name="jenis"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={createMoveMutation.isPending}
                    >
                      <SelectTrigger id="mv-jenis">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="restok">Restok (+)</SelectItem>
                        <SelectItem value="stok_awal">Stok Awal (+)</SelectItem>
                        <SelectItem value="koreksi">Koreksi Opname (+/-)</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mv-qty">
                  Qty ({selectedJenis === "koreksi" ? "boleh negatif, mis. -5" : "harus > 0"})
                </Label>
                <Input
                  id="mv-qty"
                  type="text"
                  inputMode={selectedJenis === "koreksi" ? "text" : "numeric"}
                  autoComplete="off"
                  placeholder={selectedJenis === "koreksi" ? "Contoh: -5 atau 10…" : "Contoh: 100…"}
                  className="tabular-nums"
                  disabled={createMoveMutation.isPending}
                  {...movementForm.register("qty_str")}
                />
                {movementForm.formState.errors.qty_str ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {movementForm.formState.errors.qty_str.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mv-tgl">Tanggal</Label>
                <Input
                  id="mv-tgl"
                  type="date"
                  disabled={createMoveMutation.isPending}
                  {...movementForm.register("tanggal")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mv-ket">Keterangan (opsional)</Label>
              <Input
                id="mv-ket"
                placeholder="Contoh: Hasil opname mingguan / cup pecah…"
                disabled={createMoveMutation.isPending}
                {...movementForm.register("keterangan")}
              />
            </div>

            <Button type="submit" disabled={stocks.length === 0 || createMoveMutation.isPending}>
              {createMoveMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Menyimpan…
                </>
              ) : (
                <>
                  <PackagePlus className="size-4" aria-hidden="true" />
                  Simpan Mutasi Stok
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Movement History */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Riwayat Mutasi Stok Cup</CardTitle>
          <div className="w-full sm:w-56">
            <Select value={cupFilter} onValueChange={setCupFilter}>
              <SelectTrigger aria-label="Filter jenis cup" className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Jenis Cup</SelectItem>
                {stocks.map((s) => (
                  <SelectItem key={s.cup_type_id} value={String(s.cup_type_id)}>
                    {s.nama}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {movementsQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : movements.length === 0 ? (
            <EmptyState
              icon={<CupSoda className="size-5" aria-hidden="true" />}
              title="Belum ada riwayat mutasi"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Jenis Cup</TableHead>
                  <TableHead>Mutasi</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Keterangan</TableHead>
                  <TableHead>Oleh</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((mv) => {
                  const cupName =
                    cupTypesMap.get(mv.cup_type_id)?.nama ?? `Cup #${mv.cup_type_id}`;
                  const creator =
                    usersMap.get(mv.created_by)?.nama ?? `User #${mv.created_by}`;
                  return (
                    <TableRow key={mv.id}>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(mv.tanggal)}
                      </TableCell>
                      <TableCell className="font-medium">{cupName}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            mv.jenis === "terjual"
                              ? "secondary"
                              : mv.jenis === "koreksi"
                                ? "warning"
                                : "default"
                          }
                        >
                          {CUP_MOVEMENT_LABELS[mv.jenis]}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-bold tabular-nums",
                          mv.qty < 0 ? "text-[#DC2626]" : "text-[#15803D]"
                        )}
                      >
                        {mv.qty > 0 ? `+${formatNumber(mv.qty)}` : formatNumber(mv.qty)}
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-[#475569] break-words">
                        {mv.keterangan || (mv.sale_id ? `Penjualan #${mv.sale_id}` : "-")}
                      </TableCell>
                      <TableCell className="text-xs text-[#64748B]">{creator}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Add Cup Type Dialog */}
      <Dialog open={typeModalOpen} onOpenChange={setTypeModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Jenis Cup Baru</DialogTitle>
            <DialogDescription>Contoh: Cup 14oz, Cup 16oz, Cup 22oz Jumbo.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={typeForm.handleSubmit((v) => createTypeMutation.mutate(v))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cup-type-nama">Nama Jenis Cup</Label>
              <Input
                id="cup-type-nama"
                placeholder="Masukkan nama jenis cup…"
                disabled={createTypeMutation.isPending}
                {...typeForm.register("nama")}
              />
              {typeForm.formState.errors.nama ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {typeForm.formState.errors.nama.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTypeModalOpen(false)}
                disabled={createTypeMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={createTypeMutation.isPending}>
                {createTypeMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan…
                  </>
                ) : (
                  "Simpan Jenis Cup"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
