import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MenuPhoto } from "@/components/shared/MenuPhoto";
import {
  Ban,
  Coffee,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Send,
} from "lucide-react";
import {
  addSalesApi,
  listCategoriesApi,
  listMenuItemsApi,
  listSalesApi,
  voidSaleApi,
} from "@/lib/api";
import { useMenuItemsMap } from "@/hooks/useLookupMaps";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import type { MenuItemOut, MetodeBayar, SaleOut, ShiftOut } from "@/types/api";
import { METODE_BAYAR_LABELS } from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { VoidModal } from "@/components/shared/VoidModal";
import { EmptyState } from "@/components/shared/EmptyState";

interface TallySalesTabProps {
  shift: ShiftOut;
}

export function TallySalesTab({ shift }: TallySalesTabProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<number | "all">("all");
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [metodeBayar, setMetodeBayar] = useState<MetodeBayar>("tunai");
  const [showVoid, setShowVoid] = useState(false);
  const [voidTarget, setVoidTarget] = useState<SaleOut | null>(null);

  const isShiftOpen = shift.status === "buka";

  const categoriesQuery = useQuery({
    queryKey: ["menu", "categories"],
    queryFn: listCategoriesApi,
    staleTime: 5 * 60 * 1000,
  });

  const activeItemsQuery = useQuery({
    queryKey: ["menu", "items", { aktif: true }],
    queryFn: () => listMenuItemsApi({ aktif: true }),
    staleTime: 5 * 60 * 1000,
  });

  const { map: allMenuMap } = useMenuItemsMap();

  const salesQuery = useQuery({
    queryKey: ["shift", shift.id, "sales", { termasuk_void: showVoid }],
    queryFn: () => listSalesApi(shift.id, showVoid),
  });

  const activeItems = activeItemsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];

  const groupedMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    const catNameMap = new Map(categories.map((c) => [c.id, c.nama]));
    const groups = new Map<number, { categoryId: number; categoryName: string; items: MenuItemOut[] }>();

    for (const item of activeItems) {
      if (selectedCategory !== "all" && item.category_id !== selectedCategory) {
        continue;
      }
      const catName = catNameMap.get(item.category_id) ?? `Kategori #${item.category_id}`;
      if (q && !item.nama.toLowerCase().includes(q) && !catName.toLowerCase().includes(q)) {
        continue;
      }
      const existing = groups.get(item.category_id);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(item.category_id, {
          categoryId: item.category_id,
          categoryName: catName,
          items: [item],
        });
      }
    }

    return Array.from(groups.values());
  }, [activeItems, categories, search, selectedCategory]);

  const draftSummary = useMemo(() => {
    let totalCup = 0;
    let totalHarga = 0;
    const lines: Array<{ menu_item_id: number; qty: number }> = [];
    const activeById = new Map(activeItems.map((m) => [m.id, m]));

    for (const [idStr, qty] of Object.entries(quantities)) {
      if (qty > 0) {
        const id = Number(idStr);
        const item = activeById.get(id);
        if (item) {
          totalCup += qty;
          totalHarga += item.harga * qty;
          lines.push({ menu_item_id: id, qty });
        }
      }
    }
    return { totalCup, totalHarga, lines };
  }, [quantities, activeItems]);

  const adjustQty = (itemId: number, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(10000, (prev[itemId] ?? 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const setDirectQty = (itemId: number, raw: string) => {
    const digits = raw.replace(/\D+/g, "");
    if (!digits) {
      setQuantities((prev) => {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      });
      return;
    }
    const val = Math.min(10000, Number.parseInt(digits, 10));
    setQuantities((prev) => ({ ...prev, [itemId]: val }));
  };

  const submitMutation = useMutation({
    mutationFn: () => addSalesApi(shift.id, { items: draftSummary.lines, metode_bayar: metodeBayar }),
    onSuccess: (created) => {
      toast.success(
        `${created.length} baris penjualan ${METODE_BAYAR_LABELS[metodeBayar]} berhasil disimpan`
      );
      setQuantities({});
      setMetodeBayar("tunai");
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
      void queryClient.invalidateQueries({ queryKey: ["cups", "stock"] });
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, alasan }: { id: number; alasan: string }) =>
      voidSaleApi(id, { alasan }),
    onSuccess: () => {
      toast.success("Penjualan berhasil di-void dan stok cup dikembalikan");
      setVoidTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["shift", shift.id] });
      void queryClient.invalidateQueries({ queryKey: ["cups", "stock"] });
    },
  });

  const sales = salesQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Tally Input Section */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Input Tally Penjualan</CardTitle>
          <p className="text-xs text-[#64748B]">
            Tambah jumlah cup terjual per menu, pilih cara bayar (Tunai / QRIS / GoFood / GrabFood), lalu simpan. Penjualan nontunai otomatis tercatat sebagai uang nontunai.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Search & Category Filter */}
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari menu minuman…"
                aria-label="Cari menu minuman"
                className="pl-10"
              />
            </div>

            {categories.length > 0 ? (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  className={cn(
                    "min-h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors cursor-pointer",
                    selectedCategory === "all"
                      ? "bg-[#1B4332] text-white"
                      : "bg-[#F1F5F3] text-[#475569] hover:bg-[#E8F5EE] hover:text-[#1B4332]"
                  )}
                >
                  Semua ({activeItems.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      "min-h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors cursor-pointer",
                      selectedCategory === cat.id
                        ? "bg-[#1B4332] text-white"
                        : "bg-[#F1F5F3] text-[#475569] hover:bg-[#E8F5EE] hover:text-[#1B4332]"
                    )}
                  >
                    {cat.nama}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Menu List Grouped by Category */}
          {activeItemsQuery.isLoading || categoriesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : groupedMenu.length === 0 ? (
            <EmptyState
              icon={<Coffee className="size-5" aria-hidden="true" />}
              title="Menu tidak ditemukan"
              description="Coba ubah kata kunci pencarian atau pilih kategori lain."
            />
          ) : (
            <div className="space-y-5">
              {groupedMenu.map((group) => (
                <div key={group.categoryId} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#1B4332]">
                      {group.categoryName}
                    </h4>
                    <span className="text-xs text-[#64748B] tabular-nums">
                      {group.items.length} menu
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {group.items.map((item) => {
                      const qty = quantities[item.id] ?? 0;
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors",
                            qty > 0
                              ? "border-[#1B4332]/40 bg-[#E8F5EE]/50"
                              : "border-[#E4EAE6] bg-white"
                          )}
                        >
                          <MenuPhoto nama={item.nama} size={44} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[#0F172A] truncate">
                              {item.nama}
                            </p>
                            <p className="text-xs font-medium text-[#64748B] tabular-nums">
                              {formatRupiah(item.harga)}
                              {qty > 0 ? (
                                <span className="ml-1.5 font-semibold text-[#1B4332]">
                                  · {formatRupiah(item.harga * qty)}
                                </span>
                              ) : null}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-lg"
                              aria-label={`Kurangi ${item.nama}`}
                              disabled={!isShiftOpen || qty === 0}
                              onClick={() => adjustQty(item.id, -1)}
                              className="rounded-lg"
                            >
                              <Minus className="size-4" aria-hidden="true" />
                            </Button>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Jumlah ${item.nama}`}
                              value={qty === 0 ? "" : String(qty)}
                              placeholder="0"
                              disabled={!isShiftOpen}
                              onChange={(e) => setDirectQty(item.id, e.target.value)}
                              className="h-11 w-12 rounded-lg border border-[#D4DFD8] bg-white text-center text-sm font-bold text-[#0F172A] tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]"
                            />
                            <Button
                              type="button"
                              variant={qty > 0 ? "default" : "secondary"}
                              size="icon-lg"
                              aria-label={`Tambah ${item.nama}`}
                              disabled={!isShiftOpen}
                              onClick={() => adjustQty(item.id, 1)}
                              className="rounded-lg"
                            >
                              <Plus className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sticky Bottom Summary Bar when draft > 0 */}
      {draftSummary.totalCup > 0 ? (
        <div className="sticky bottom-16 sm:bottom-4 z-10 rounded-2xl border border-[#1B4332]/20 bg-[#1B4332] px-4 py-3.5 text-white shadow-lg">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between sm:justify-start sm:gap-5">
              <div>
                <p className="text-[11px] font-medium text-emerald-100/80 uppercase tracking-wider">
                  Total Cup
                </p>
                <p className="text-lg font-extrabold tabular-nums">
                  {formatNumber(draftSummary.totalCup)} cup
                </p>
              </div>
              <div className="h-8 w-px bg-white/20" />
              <div>
                <p className="text-[11px] font-medium text-emerald-100/80 uppercase tracking-wider">
                  Estimasi Subtotal
                </p>
                <p className="text-lg font-extrabold tabular-nums">
                  {formatRupiah(draftSummary.totalHarga)}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <p className="text-[11px] font-medium text-emerald-100/80 uppercase tracking-wider">
                Cara Bayar
              </p>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cara bayar penjualan">
                {(Object.keys(METODE_BAYAR_LABELS) as MetodeBayar[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={metodeBayar === m}
                    onClick={() => setMetodeBayar(m)}
                    className={cn(
                      "min-h-9 rounded-lg border px-3 text-sm font-semibold transition-colors",
                      metodeBayar === m
                        ? "border-white bg-white text-[#1B4332]"
                        : "border-white/30 text-white hover:bg-white/10"
                    )}
                  >
                    {METODE_BAYAR_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={() => setQuantities({})}
                disabled={submitMutation.isPending}
                className="text-emerald-100 hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reset
              </Button>
              <Button
                type="button"
                size="lg"
                disabled={submitMutation.isPending || !isShiftOpen}
                onClick={() => submitMutation.mutate()}
                className="flex-1 sm:flex-none bg-white text-[#1B4332] hover:bg-[#E8F5EE]"
              >
                {submitMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan…
                  </>
                ) : (
                  <>
                    <Send className="size-4" aria-hidden="true" />
                    Simpan {METODE_BAYAR_LABELS[metodeBayar]} ({draftSummary.lines.length} menu)
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Sales History Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Riwayat Penjualan Laci Ini</CardTitle>
            <p className="text-xs text-[#64748B]">
              Koreksi kesalahan input dilakukan lewat tombol Void selama laci buka.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="sales-show-void"
              checked={showVoid}
              onCheckedChange={setShowVoid}
            />
            <Label htmlFor="sales-show-void" className="text-xs text-[#475569] cursor-pointer">
              Tampilkan Void
            </Label>
          </div>
        </CardHeader>
        <CardContent>
          {salesQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : sales.length === 0 ? (
            <EmptyState
              icon={<Coffee className="size-5" aria-hidden="true" />}
              title="Belum ada penjualan tercatat"
              description="Gunakan formulir tally di atas untuk mencatat cup terjual pada shift ini."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Menu</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Harga</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                  <TableHead>Bayar</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.map((sale) => {
                  const menuName =
                    allMenuMap.get(sale.menu_item_id)?.nama ?? `Menu #${sale.menu_item_id}`;
                  const isVoid = sale.status === "void";
                  return (
                    <TableRow key={sale.id} className={cn(isVoid && "bg-red-50/35 text-[#64748B]")}>
                      <TableCell>
                        <p className={cn("font-medium", isVoid && "line-through")}>
                          {menuName}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {formatDateTime(sale.created_at)}
                        </p>
                        {isVoid && sale.void_reason ? (
                          <p className="mt-0.5 text-xs text-[#DC2626]">
                            Alasan void: {sale.void_reason}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatNumber(sale.qty)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatRupiah(sale.harga_satuan)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          isVoid && "line-through text-[#64748B]"
                        )}
                      >
                        {formatRupiah(sale.subtotal)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={sale.metode_bayar === "tunai" ? "outline" : "secondary"}>
                          {METODE_BAYAR_LABELS[sale.metode_bayar] ?? sale.metode_bayar}
                        </Badge>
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
                            onClick={() => setVoidTarget(sale)}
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
        title="Void Penjualan"
        itemSummary={
          voidTarget
            ? `${allMenuMap.get(voidTarget.menu_item_id)?.nama ?? `Menu #${voidTarget.menu_item_id}`} × ${voidTarget.qty} (${formatRupiah(voidTarget.subtotal)}, ${METODE_BAYAR_LABELS[voidTarget.metode_bayar]})`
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
