import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Coffee, Edit2, FolderPlus, Loader2, Plus, Search } from "lucide-react";
import {
  createCategoryApi,
  createMenuItemApi,
  listCategoriesApi,
  listCupTypesApi,
  listMenuItemsApi,
  updateMenuItemApi,
} from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import type { MenuItemOut } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { EmptyState } from "@/components/shared/EmptyState";

const categorySchema = z.object({
  nama: z.string().trim().min(1, "Nama kategori wajib diisi").max(50, "Maksimal 50 karakter"),
});

const menuItemSchema = z.object({
  category_id: z.string().min(1, "Kategori wajib dipilih"),
  cup_type_id: z.string(), // "none" or stringified number
  nama: z.string().trim().min(1, "Nama menu wajib diisi").max(100, "Maksimal 100 karakter"),
  harga: z
    .number({ error: "Harga wajib diisi" })
    .int("Harga harus bilangan bulat")
    .gt(0, "Harga harus lebih dari Rp0")
    .max(100_000_000, "Maksimal Rp100.000.000"),
  hpp: z.number().int().min(0).max(100_000_000).optional(),
  aktif: z.boolean(),
});

type CategoryFormValues = z.infer<typeof categorySchema>;
type MenuItemFormValues = z.infer<typeof menuItemSchema>;

export function AdminMenuPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemOut | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["menu", "categories"],
    queryFn: listCategoriesApi,
  });

  const cupTypesQuery = useQuery({
    queryKey: ["cups", "types"],
    queryFn: listCupTypesApi,
  });

  const itemsQuery = useQuery({
    queryKey: ["menu", "items"],
    queryFn: () => listMenuItemsApi(),
  });

  const categories = categoriesQuery.data ?? [];
  const cupTypes = cupTypesQuery.data ?? [];
  const items = itemsQuery.data ?? [];

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.nama])), [categories]);
  const cupMap = useMemo(() => new Map(cupTypes.map((c) => [c.id, c.nama])), [cupTypes]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (catFilter !== "all" && String(item.category_id) !== catFilter) return false;
      if (q) {
        const catName = catMap.get(item.category_id)?.toLowerCase() ?? "";
        if (!item.nama.toLowerCase().includes(q) && !catName.includes(q)) return false;
      }
      return true;
    });
  }, [items, catFilter, search, catMap]);

  const catForm = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { nama: "" },
  });

  const itemForm = useForm<MenuItemFormValues>({
    resolver: zodResolver(menuItemSchema),
    defaultValues: {
      category_id: "",
      cup_type_id: "none",
      nama: "",
      harga: undefined as unknown as number,
      hpp: undefined,
      aktif: true,
    },
  });

  useEffect(() => {
    if (itemModalOpen) {
      if (editingItem) {
        itemForm.reset({
          category_id: String(editingItem.category_id),
          cup_type_id: editingItem.cup_type_id ? String(editingItem.cup_type_id) : "none",
          nama: editingItem.nama,
          harga: editingItem.harga,
          hpp: editingItem.hpp ?? undefined,
          aktif: editingItem.aktif,
        });
      } else {
        itemForm.reset({
          category_id: categories[0] ? String(categories[0].id) : "",
          cup_type_id: "none",
          nama: "",
          harga: undefined as unknown as number,
          hpp: undefined,
          aktif: true,
        });
      }
    }
  }, [itemModalOpen, editingItem, categories, itemForm]);

  const createCatMutation = useMutation({
    mutationFn: (values: CategoryFormValues) => createCategoryApi(values),
    onSuccess: (created) => {
      toast.success(`Kategori "${created.nama}" ditambahkan`);
      catForm.reset({ nama: "" });
      setCatModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["menu", "categories"] });
    },
  });

  const saveItemMutation = useMutation({
    mutationFn: (values: MenuItemFormValues) => {
      const payload = {
        category_id: Number(values.category_id),
        cup_type_id: values.cup_type_id === "none" ? null : Number(values.cup_type_id),
        nama: values.nama,
        harga: values.harga,
        hpp: values.hpp ?? null,
        aktif: values.aktif,
      };
      return editingItem
        ? updateMenuItemApi(editingItem.id, payload)
        : createMenuItemApi(payload);
    },
    onSuccess: (saved) => {
      toast.success(
        editingItem ? `Menu "${saved.nama}" diperbarui` : `Menu "${saved.nama}" ditambahkan`
      );
      setItemModalOpen(false);
      setEditingItem(null);
      void queryClient.invalidateQueries({ queryKey: ["menu", "items"] });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, aktif }: { id: number; aktif: boolean }) =>
      updateMenuItemApi(id, { aktif }),
    onSuccess: (updated) => {
      toast.success(
        `Menu "${updated.nama}" ${updated.aktif ? "diaktifkan" : "dinonaktifkan"}`
      );
      void queryClient.invalidateQueries({ queryKey: ["menu", "items"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu & Kategori"
        description="Kelola daftar minuman FnB, harga jual, jenis cup, dan status aktif. Perubahan harga aman karena transaksi lama menyimpan snapshot."
        actions={
          <>
            <Button variant="outline" onClick={() => setCatModalOpen(true)}>
              <FolderPlus className="size-4" aria-hidden="true" />
              Tambah Kategori
            </Button>
            <Button
              onClick={() => {
                setEditingItem(null);
                setItemModalOpen(true);
              }}
              disabled={categories.length === 0}
            >
              <Plus className="size-4" aria-hidden="true" />
              Tambah Menu
            </Button>
          </>
        }
      />

      {/* Category Chips */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Kategori Menu ({categories.length})</CardTitle>
          <CardDescription>Klik kategori untuk memfilter daftar item di bawah.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={catFilter === "all" ? "default" : "outline"}
              onClick={() => setCatFilter("all")}
            >
              Semua ({items.length})
            </Button>
            {categories.map((c) => {
              const count = items.filter((i) => i.category_id === c.id).length;
              return (
                <Button
                  key={c.id}
                  size="sm"
                  variant={catFilter === String(c.id) ? "default" : "outline"}
                  onClick={() => setCatFilter(String(c.id))}
                >
                  {c.nama} ({count})
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Menu Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Daftar Item Menu ({filteredItems.length})</CardTitle>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama menu atau kategori…"
              aria-label="Cari menu"
              className="pl-9 h-10"
            />
          </div>
        </CardHeader>
        <CardContent>
          {itemsQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              icon={<Coffee className="size-5" aria-hidden="true" />}
              title="Menu tidak ditemukan"
              description="Tambahkan menu baru atau ubah kata kunci pencarian."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Menu</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Jenis Cup</TableHead>
                  <TableHead className="text-right">Harga</TableHead>
                  <TableHead className="text-right">HPP / cup</TableHead>
                  <TableHead>Status Aktif</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item) => (
                  <TableRow key={item.id} className={!item.aktif ? "opacity-70" : undefined}>
                    <TableCell className="font-semibold">{item.nama}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {catMap.get(item.category_id) ?? `#${item.category_id}`}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-[#475569]">
                      {item.cup_type_id
                        ? (cupMap.get(item.cup_type_id) ?? `Cup #${item.cup_type_id}`)
                        : "Tanpa cup"}
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums">
                      {formatRupiah(item.harga)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums text-[#475569]">
                      {item.hpp !== null && item.hpp !== undefined ? (
                        <span>
                          {formatRupiah(item.hpp)}{" "}
                          <span className="text-[#94A3B8]">({Math.round((item.hpp * 100) / item.harga)}%)</span>
                        </span>
                      ) : (
                        <span className="text-[#94A3B8]">pakai % pengaturan</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={item.aktif}
                          aria-label={`Status aktif ${item.nama}`}
                          disabled={toggleActiveMutation.isPending}
                          onCheckedChange={(checked) =>
                            toggleActiveMutation.mutate({ id: item.id, aktif: checked })
                          }
                        />
                        <span className="text-xs font-medium text-[#475569]">
                          {item.aktif ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingItem(item);
                          setItemModalOpen(true);
                        }}
                      >
                        <Edit2 className="size-3.5" aria-hidden="true" />
                        Ubah
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Add Category Dialog */}
      <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Kategori Menu</DialogTitle>
            <DialogDescription>Contoh: Matcha Series, Es Teh, Kopi Susu.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={catForm.handleSubmit((v) => createCatMutation.mutate(v))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cat-nama">Nama Kategori</Label>
              <Input
                id="cat-nama"
                placeholder="Masukkan nama kategori…"
                disabled={createCatMutation.isPending}
                {...catForm.register("nama")}
              />
              {catForm.formState.errors.nama ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {catForm.formState.errors.nama.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCatModalOpen(false)}
                disabled={createCatMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={createCatMutation.isPending}>
                {createCatMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan…
                  </>
                ) : (
                  "Simpan Kategori"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Menu Item Dialog */}
      <Dialog open={itemModalOpen} onOpenChange={setItemModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingItem ? "Ubah Menu" : "Tambah Menu Baru"}</DialogTitle>
            <DialogDescription>
              Menu yang memiliki jenis cup akan memotong stok cup otomatis saat terjual.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={itemForm.handleSubmit((v) => saveItemMutation.mutate(v))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="item-nama">Nama Menu</Label>
              <Input
                id="item-nama"
                placeholder="Contoh: Matcha OG Regular…"
                disabled={saveItemMutation.isPending}
                {...itemForm.register("nama")}
              />
              {itemForm.formState.errors.nama ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {itemForm.formState.errors.nama.message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="item-cat">Kategori</Label>
                <Controller
                  control={itemForm.control}
                  name="category_id"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={saveItemMutation.isPending}
                    >
                      <SelectTrigger id="item-cat">
                        <SelectValue placeholder="Pilih kategori…" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.nama}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {itemForm.formState.errors.category_id ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {itemForm.formState.errors.category_id.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="item-cup">Jenis Cup</Label>
                <Controller
                  control={itemForm.control}
                  name="cup_type_id"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={saveItemMutation.isPending}
                    >
                      <SelectTrigger id="item-cup">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Tidak memotong stok cup</SelectItem>
                        {cupTypes.map((ct) => (
                          <SelectItem key={ct.id} value={String(ct.id)}>
                            {ct.nama}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="item-harga">Harga Jual (Rp)</Label>
              <Controller
                control={itemForm.control}
                name="harga"
                render={({ field }) => (
                  <RupiahInput
                    id="item-harga"
                    value={field.value}
                    onValueChange={field.onChange}
                    allowZero={false}
                    placeholder="Contoh: 15.000…"
                    disabled={saveItemMutation.isPending}
                  />
                )}
              />
              {itemForm.formState.errors.harga ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {itemForm.formState.errors.harga.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="item-hpp">HPP per Cup (Rp, opsional)</Label>
              <Controller
                control={itemForm.control}
                name="hpp"
                render={({ field }) => (
                  <RupiahInput
                    id="item-hpp"
                    value={field.value}
                    onValueChange={field.onChange}
                    placeholder="Kosongkan untuk memakai HPP % di Pengaturan"
                    disabled={saveItemMutation.isPending}
                  />
                )}
              />
              <p className="text-xs text-[#64748B]">
                Isi dari data resep bila ada. Kosong = HPP dihitung dari persentase di Pengaturan.
              </p>
            </div>

            <div className="flex items-center gap-2.5 rounded-lg border border-[#E4EAE6] bg-[#F8FAF9] px-3.5 py-2.5">
              <Controller
                control={itemForm.control}
                name="aktif"
                render={({ field }) => (
                  <Switch
                    id="item-aktif"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
              <Label htmlFor="item-aktif" className="text-xs text-[#334155] cursor-pointer">
                Menu aktif dan tampil di form tally penjualan kasir
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setItemModalOpen(false)}
                disabled={saveItemMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saveItemMutation.isPending}>
                {saveItemMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan…
                  </>
                ) : editingItem ? (
                  "Simpan Perubahan"
                ) : (
                  "Tambah Menu"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
