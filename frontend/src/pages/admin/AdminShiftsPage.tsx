import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { METODE_BAYAR_LABELS } from "@/types/api";
import { ShiftActivityCard } from "@/components/shared/ActivityTable";
import { Ban, Clock, Eye } from "lucide-react";
import {
  getShiftSummaryApi,
  reopenShiftApi,
  listDepositsApi,
  listExpensesApi,
  listNoncashApi,
  listSalesApi,
  listShiftsApi,
  voidDepositApi,
  voidExpenseApi,
  voidNoncashApi,
  voidSaleApi,
} from "@/lib/api";
import { useMenuItemsMap, useUsersMap } from "@/hooks/useLookupMaps";
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  formatRupiahSigned,
  formatTime,
} from "@/lib/format";
import {
  EXPENSE_KATEGORI_LABELS,
  LOKASI_LABELS,
  NONCASH_METODE_LABELS,
  SHIFT_STATUS_LABELS,
  type ShiftOut,
  type ShiftStatus,
} from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { VoidModal } from "@/components/shared/VoidModal";

type VoidTarget =
  | { kind: "sale"; id: number; summary: string }
  | { kind: "noncash"; id: number; summary: string }
  | { kind: "expense"; id: number; summary: string }
  | { kind: "deposit"; id: number; summary: string };

function ShiftDetailDrawer({
  shift,
  userName,
  onClose,
}: {
  shift: ShiftOut | null;
  userName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { map: menuMap } = useMenuItemsMap();
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);

  const shiftId = shift?.id;
  const isOpen = shift?.status === "buka";

  const summaryQuery = useQuery({
    queryKey: ["shift", shiftId, "ringkasan"],
    queryFn: () => getShiftSummaryApi(shiftId!),
    enabled: Boolean(shiftId),
  });

  const salesQuery = useQuery({
    queryKey: ["shift", shiftId, "sales", { termasuk_void: true }],
    queryFn: () => listSalesApi(shiftId!, true),
    enabled: Boolean(shiftId),
  });

  const noncashQuery = useQuery({
    queryKey: ["shift", shiftId, "noncash", { termasuk_void: true }],
    queryFn: () => listNoncashApi(shiftId!, true),
    enabled: Boolean(shiftId),
  });

  const expensesQuery = useQuery({
    queryKey: ["shift", shiftId, "expenses", { termasuk_void: true }],
    queryFn: () => listExpensesApi({ shift_id: shiftId!, termasuk_void: true }),
    enabled: Boolean(shiftId),
  });

  const depositsQuery = useQuery({
    queryKey: ["shift", shiftId, "deposits", { termasuk_void: true }],
    queryFn: () => listDepositsApi({ shift_id: shiftId!, termasuk_void: true }),
    enabled: Boolean(shiftId),
  });

  const voidMutation = useMutation({
    mutationFn: async ({ target, alasan }: { target: VoidTarget; alasan: string }) => {
      if (target.kind === "sale") return voidSaleApi(target.id, { alasan });
      if (target.kind === "noncash") return voidNoncashApi(target.id, { alasan });
      if (target.kind === "expense") return voidExpenseApi(target.id, { alasan });
      return voidDepositApi(target.id, { alasan });
    },
    onSuccess: () => {
      toast.success("Transaksi berhasil di-void");
      setVoidTarget(null);
      if (shiftId) {
        void queryClient.invalidateQueries({ queryKey: ["shift", shiftId] });
      }
      void queryClient.invalidateQueries({ queryKey: ["shifts"] });
      void queryClient.invalidateQueries({ queryKey: ["cups", "stock"] });
    },
  });

  const [reopenAlasan, setReopenAlasan] = useState("");
  const reopenMutation = useMutation({
    mutationFn: () => reopenShiftApi(shiftId!, { alasan: reopenAlasan.trim() }),
    onSuccess: () => {
      toast.success("Laci dibuka ulang. Koreksi transaksi lalu tutup lagi dari menu Laci Hari Ini.");
      setReopenAlasan("");
      if (shiftId) void queryClient.invalidateQueries({ queryKey: ["shift", shiftId] });
      void queryClient.invalidateQueries({ queryKey: ["shifts"] });
      void queryClient.invalidateQueries({ queryKey: ["shift", "aktif"] });
      onClose();
    },
  });

  const summary = summaryQuery.data;

  return (
    <>
      <Sheet open={Boolean(shift)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent side="right" className="max-w-3xl">
          {shift ? (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle>Detail Laci #{shift.id}</SheetTitle>
                  <Badge variant={isOpen ? "default" : "secondary"}>
                    {SHIFT_STATUS_LABELS[shift.status]}
                  </Badge>
                  <Badge variant="outline">{LOKASI_LABELS[shift.lokasi]}</Badge>
                </div>
                <SheetDescription>
                  Dibuka oleh {userName} · {formatDate(shift.tanggal)} ({formatTime(shift.dibuka_at)}
                  {shift.ditutup_at ? ` – ${formatTime(shift.ditutup_at)}` : " – sekarang"})
                </SheetDescription>
              </SheetHeader>

              {/* Summary Grid */}
              {summaryQuery.isLoading ? (
                <Skeleton className="h-44 w-full" />
              ) : summary ? (
                <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-4 space-y-3 text-sm tabular-nums">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-[#64748B]">Modal Awal</p>
                      <p className="font-bold">{formatRupiah(summary.modal_awal)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Total Penjualan</p>
                      <p className="font-bold">{formatRupiah(summary.penjualan)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Nontunai</p>
                      <p className="font-bold">{formatRupiah(summary.nontunai)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Penjualan Tunai</p>
                      <p className="font-bold text-[#15803D]">
                        {formatRupiah(summary.penjualan_tunai)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Uang JNE Tunai</p>
                      <p className="font-bold">{formatRupiah(summary.jne_tunai)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Belanja Laci</p>
                      <p className="font-bold text-[#DC2626]">
                        {formatRupiah(summary.pengeluaran_laci)}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#D4DFD8] pt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-[#64748B]">
                        {isOpen ? "Laci Seharusnya (sblm setoran)" : "Laci Seharusnya"}
                      </p>
                      <p className="font-extrabold text-[#1B4332]">
                        {formatRupiah(summary.laci_seharusnya)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Setoran Tunai</p>
                      <p className="font-bold">{formatRupiah(summary.setoran_tunai)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Uang Fisik Akhir</p>
                      <p className="font-bold">{formatRupiah(summary.uang_fisik_akhir)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Selisih</p>
                      <p
                        className={cn(
                          "font-extrabold",
                          summary.selisih === null
                            ? "text-[#94A3B8]"
                            : summary.selisih < 0
                              ? "text-[#DC2626]"
                              : "text-[#15803D]"
                        )}
                      >
                        {summary.selisih === null
                          ? "-"
                          : summary.selisih === 0
                            ? "Rp0"
                            : formatRupiahSigned(summary.selisih)}
                      </p>
                    </div>
                  </div>

                  {shift.alasan_selisih ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                      <strong>Alasan selisih:</strong> {shift.alasan_selisih}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <ShiftActivityCard shiftId={shift.id} />

              {!isOpen ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                  <p className="text-xs text-amber-950">
                    <strong>Koreksi setelah tutup:</strong> buka ulang laci ini untuk void atau menambah transaksi
                    yang salah input. Angka tutup dikosongkan dan alasan tercatat di audit log.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={reopenAlasan}
                      onChange={(e) => setReopenAlasan(e.target.value)}
                      placeholder="Alasan buka ulang (min. 5 karakter)"
                      aria-label="Alasan buka ulang laci"
                      className="h-10 flex-1 rounded-lg border border-[#E4EAE6] bg-white px-3 text-sm"
                    />
                    <Button
                      variant="outline"
                      disabled={reopenAlasan.trim().length < 5 || reopenMutation.isPending}
                      onClick={() => reopenMutation.mutate()}
                    >
                      Buka Ulang Laci
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Transaction Lists */}
              <Tabs defaultValue="sales" className="w-full">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="sales">
                    Penjualan ({salesQuery.data?.length ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="noncash">
                    Nontunai ({noncashQuery.data?.length ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="expenses">
                    Belanja ({expensesQuery.data?.length ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="jne">
                    JNE ({depositsQuery.data?.length ?? 0})
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="sales">
                  {salesQuery.isLoading ? (
                    <Skeleton className="h-32 w-full" />
                  ) : (salesQuery.data?.length ?? 0) === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">Tidak ada penjualan.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Menu</TableHead>
                          <TableHead className="text-right">Qty</TableHead>
                          <TableHead className="text-right">Subtotal</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {salesQuery.data?.map((s) => {
                          const name = menuMap.get(s.menu_item_id)?.nama ?? `Menu #${s.menu_item_id}`;
                          const isVoid = s.status === "void";
                          return (
                            <TableRow key={s.id} className={cn(isVoid && "bg-red-50/40 text-[#64748B]")}>
                              <TableCell>
                                <p className={cn("font-medium", isVoid && "line-through")}>{name}</p>
                                <p className="text-xs text-[#64748B]">{METODE_BAYAR_LABELS[s.metode_bayar] ?? s.metode_bayar}</p>
                                {isVoid && s.void_reason ? (
                                  <p className="text-xs text-[#DC2626]">{s.void_reason}</p>
                                ) : null}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">{formatNumber(s.qty)}</TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {formatRupiah(s.subtotal)}
                              </TableCell>
                              <TableCell>
                                <Badge variant={isVoid ? "destructive" : "positive"}>
                                  {isVoid ? "Void" : "Aktif"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                {!isVoid && isOpen ? (
                                  <Button
                                    size="sm"
                                    variant="destructive-outline"
                                    onClick={() =>
                                      setVoidTarget({
                                        kind: "sale",
                                        id: s.id,
                                        summary: `${name} × ${s.qty} (${formatRupiah(s.subtotal)})`,
                                      })
                                    }
                                  >
                                    <Ban className="size-3.5" aria-hidden="true" />
                                    Void
                                  </Button>
                                ) : (
                                  "-"
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>

                <TabsContent value="noncash">
                  {(noncashQuery.data?.length ?? 0) === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">Tidak ada nontunai.</p>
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
                        {noncashQuery.data?.map((n) => {
                          const isVoid = n.status === "void";
                          return (
                            <TableRow key={n.id} className={cn(isVoid && "bg-red-50/40 text-[#64748B]")}>
                              <TableCell>
                                <Badge variant="outline">{NONCASH_METODE_LABELS[n.metode]}</Badge>
                                {isVoid && n.void_reason ? (
                                  <p className="mt-1 text-xs text-[#DC2626]">{n.void_reason}</p>
                                ) : null}
                              </TableCell>
                              <TableCell className="text-xs text-[#64748B]">
                                {formatDateTime(n.created_at)}
                              </TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {formatRupiah(n.nominal)}
                              </TableCell>
                              <TableCell>
                                <Badge variant={isVoid ? "destructive" : "positive"}>
                                  {isVoid ? "Void" : "Aktif"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                {!isVoid && isOpen ? (
                                  <Button
                                    size="sm"
                                    variant="destructive-outline"
                                    onClick={() =>
                                      setVoidTarget({
                                        kind: "noncash",
                                        id: n.id,
                                        summary: `${NONCASH_METODE_LABELS[n.metode]} ${formatRupiah(n.nominal)}`,
                                      })
                                    }
                                  >
                                    <Ban className="size-3.5" aria-hidden="true" />
                                    Void
                                  </Button>
                                ) : (
                                  "-"
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>

                <TabsContent value="expenses">
                  {(expensesQuery.data?.length ?? 0) === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">Tidak ada belanja laci.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Kategori</TableHead>
                          <TableHead className="text-right">Nominal</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {expensesQuery.data?.map((e) => {
                          const isVoid = e.status === "void";
                          return (
                            <TableRow key={e.id} className={cn(isVoid && "bg-red-50/40 text-[#64748B]")}>
                              <TableCell>
                                <p className={cn("font-medium", isVoid && "line-through")}>
                                  {EXPENSE_KATEGORI_LABELS[e.kategori]}
                                </p>
                                {e.keterangan ? (
                                  <p className="text-xs text-[#64748B]">{e.keterangan}</p>
                                ) : null}
                                {isVoid && e.void_reason ? (
                                  <p className="text-xs text-[#DC2626]">{e.void_reason}</p>
                                ) : null}
                              </TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {formatRupiah(e.nominal)}
                              </TableCell>
                              <TableCell>
                                <Badge variant={isVoid ? "destructive" : "positive"}>
                                  {isVoid ? "Void" : "Aktif"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                {!isVoid && isOpen ? (
                                  <Button
                                    size="sm"
                                    variant="destructive-outline"
                                    onClick={() =>
                                      setVoidTarget({
                                        kind: "expense",
                                        id: e.id,
                                        summary: `${EXPENSE_KATEGORI_LABELS[e.kategori]} ${formatRupiah(e.nominal)}`,
                                      })
                                    }
                                  >
                                    <Ban className="size-3.5" aria-hidden="true" />
                                    Void
                                  </Button>
                                ) : (
                                  "-"
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>

                <TabsContent value="jne">
                  {(depositsQuery.data?.length ?? 0) === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">Tidak ada uang JNE terikat shift ini.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Metode</TableHead>
                          <TableHead className="text-right">Nominal</TableHead>
                          <TableHead className="text-right">Komisi</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {depositsQuery.data?.map((d) => {
                          const isVoid = d.status === "void";
                          return (
                            <TableRow key={d.id} className={cn(isVoid && "bg-red-50/40 text-[#64748B]")}>
                              <TableCell>
                                <Badge variant="outline">
                                  {d.metode === "cash" ? "Tunai" : "QRIS"}
                                </Badge>
                                {isVoid && d.void_reason ? (
                                  <p className="mt-1 text-xs text-[#DC2626]">{d.void_reason}</p>
                                ) : null}
                              </TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {formatRupiah(d.nominal)}
                              </TableCell>
                              <TableCell className="text-right text-xs text-[#15803D] tabular-nums">
                                {formatRupiah(d.komisi)} ({d.komisi_persen}%)
                              </TableCell>
                              <TableCell>
                                <Badge variant={isVoid ? "destructive" : "positive"}>
                                  {isVoid ? "Void" : "Aktif"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                {!isVoid && isOpen ? (
                                  <Button
                                    size="sm"
                                    variant="destructive-outline"
                                    onClick={() =>
                                      setVoidTarget({
                                        kind: "deposit",
                                        id: d.id,
                                        summary: `JNE ${d.metode} ${formatRupiah(d.nominal)}`,
                                      })
                                    }
                                  >
                                    <Ban className="size-3.5" aria-hidden="true" />
                                    Void
                                  </Button>
                                ) : (
                                  "-"
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>
              </Tabs>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <VoidModal
        open={Boolean(voidTarget)}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        title="Void Transaksi Shift"
        itemSummary={voidTarget?.summary}
        isPending={voidMutation.isPending}
        onConfirm={async (alasan) => {
          if (!voidTarget) return;
          await voidMutation.mutateAsync({ target: voidTarget, alasan });
        }}
      />
    </>
  );
}

export function AdminShiftsPage() {
  const [mulai, setMulai] = useState("");
  const [selesai, setSelesai] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ShiftStatus>("all");
  const [userFilter, setUserFilter] = useState<string>("all");
  const [selectedShift, setSelectedShift] = useState<ShiftOut | null>(null);

  const { data: users = [], map: usersMap } = useUsersMap(true);

  const shiftsQuery = useQuery({
    queryKey: ["shifts", "admin", { mulai, selesai, statusFilter, userFilter }],
    queryFn: () =>
      listShiftsApi({
        mulai: mulai || undefined,
        selesai: selesai || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        user_id: userFilter === "all" ? undefined : Number(userFilter),
        limit: 100,
      }),
  });

  const shifts = shiftsQuery.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Semua Shift"
        description="Pantau shift aktif dan selesai dari seluruh karyawan beserta rincian laci dan transaksi."
      />

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <Label htmlFor="f-shift-mulai">Mulai</Label>
              <Input
                id="f-shift-mulai"
                type="date"
                value={mulai}
                onChange={(e) => setMulai(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-shift-selesai">Selesai</Label>
              <Input
                id="f-shift-selesai"
                type="date"
                value={selesai}
                onChange={(e) => setSelesai(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-shift-status">Status</Label>
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as "all" | ShiftStatus)}
              >
                <SelectTrigger id="f-shift-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Status</SelectItem>
                  <SelectItem value="buka">Buka</SelectItem>
                  <SelectItem value="tutup">Tutup</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-shift-user">Karyawan</Label>
              <Select value={userFilter} onValueChange={setUserFilter}>
                <SelectTrigger id="f-shift-user">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Karyawan</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.nama} (@{u.username})
                    </SelectItem>
                  ))}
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
                  setStatusFilter("all");
                  setUserFilter("all");
                }}
              >
                Reset Filter
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Shifts Table */}
      <Card>
        <CardContent className="pt-5">
          {shiftsQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : shifts.length === 0 ? (
            <EmptyState
              icon={<Clock className="size-5" aria-hidden="true" />}
              title="Tidak ada shift ditemukan"
              description="Ubah filter tanggal, status, atau karyawan untuk melihat data shift lainnya."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shift & Tanggal</TableHead>
                  <TableHead>Karyawan</TableHead>
                  <TableHead>Lokasi</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Modal Awal</TableHead>
                  <TableHead className="text-right">Setoran Tunai</TableHead>
                  <TableHead className="text-right">Selisih</TableHead>
                  <TableHead className="text-right">Detail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shifts.map((s) => {
                  const userName = usersMap.get(s.user_id)?.nama ?? `User #${s.user_id}`;
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <p className="font-semibold">#{s.id}</p>
                        <p className="text-xs text-[#64748B]">
                          {formatDate(s.tanggal)} · {formatTime(s.dibuka_at)}
                        </p>
                      </TableCell>
                      <TableCell className="font-medium">{userName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{LOKASI_LABELS[s.lokasi]}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={s.status === "buka" ? "default" : "secondary"}>
                          {SHIFT_STATUS_LABELS[s.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatRupiah(s.modal_awal)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatRupiah(s.setoran_tunai)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-bold tabular-nums",
                          s.selisih === null
                            ? "text-[#94A3B8]"
                            : s.selisih < 0
                              ? "text-[#DC2626]"
                              : "text-[#15803D]"
                        )}
                      >
                        {s.selisih === null
                          ? "-"
                          : s.selisih === 0
                            ? "Rp0"
                            : formatRupiahSigned(s.selisih)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedShift(s)}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          Detail
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ShiftDetailDrawer
        shift={selectedShift}
        userName={
          selectedShift
            ? (usersMap.get(selectedShift.user_id)?.nama ?? `User #${selectedShift.user_id}`)
            : ""
        }
        onClose={() => setSelectedShift(null)}
      />
    </div>
  );
}
