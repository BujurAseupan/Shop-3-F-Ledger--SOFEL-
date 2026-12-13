import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { AlertTriangle, CupSoda, Loader2, PackagePlus } from "lucide-react";
import { createCupMovementApi, getCupStockApi } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/EmptyState";

const restokSchema = z.object({
  cup_type_id: z.string().min(1, "Pilih jenis cup"),
  qty: z
    .number({ error: "Jumlah restok wajib diisi" })
    .int("Jumlah harus bilangan bulat")
    .gt(0, "Jumlah restok harus lebih dari 0"),
  keterangan: z.string().max(300, "Maksimal 300 karakter").optional(),
});

type RestokValues = z.infer<typeof restokSchema>;

export function CupStockTab() {
  const queryClient = useQueryClient();

  const stockQuery = useQuery({
    queryKey: ["cups", "stock"],
    queryFn: getCupStockApi,
  });

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RestokValues>({
    resolver: zodResolver(restokSchema),
    defaultValues: {
      cup_type_id: "",
      qty: undefined as unknown as number,
      keterangan: "",
    },
  });

  const restokMutation = useMutation({
    mutationFn: (values: RestokValues) =>
      createCupMovementApi({
        cup_type_id: Number(values.cup_type_id),
        jenis: "restok",
        qty: values.qty,
        keterangan: values.keterangan?.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(`Restok +${formatNumber(created.qty)} cup berhasil dicatat`);
      reset({
        cup_type_id: String(created.cup_type_id),
        qty: undefined as unknown as number,
        keterangan: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["cups"] });
    },
  });

  const stocks = stockQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Stock Cards */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Stok Cup Terkini</CardTitle>
          <p className="text-xs text-[#64748B]">
            Stok berkurang otomatis setiap kali tally penjualan disimpan.
          </p>
        </CardHeader>
        <CardContent>
          {stockQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : stocks.length === 0 ? (
            <EmptyState
              icon={<CupSoda className="size-5" aria-hidden="true" />}
              title="Belum ada jenis cup terdaftar"
              description="Admin perlu menambahkan jenis cup di menu Stok Cup terlebih dahulu."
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

      {/* Restok Cup Form */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Catat Restok Cup</CardTitle>
          <p className="text-xs text-[#64748B]">
            Isi saat ada penambahan stok cup baru masuk ke outlet (qty harus &gt; 0).
          </p>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit((values) => restokMutation.mutate(values))}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="restok-cup-type">Jenis Cup</Label>
                <Controller
                  control={control}
                  name="cup_type_id"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={stocks.length === 0 || restokMutation.isPending}
                    >
                      <SelectTrigger id="restok-cup-type">
                        <SelectValue placeholder="Pilih jenis cup…" />
                      </SelectTrigger>
                      <SelectContent>
                        {stocks.map((s) => (
                          <SelectItem key={s.cup_type_id} value={String(s.cup_type_id)}>
                            {s.nama} (stok: {formatNumber(s.stok)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.cup_type_id ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.cup_type_id.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="restok-qty">Jumlah Masuk (pcs)</Label>
                <Controller
                  control={control}
                  name="qty"
                  render={({ field }) => (
                    <Input
                      id="restok-qty"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="Contoh: 100…"
                      className="tabular-nums"
                      value={field.value === undefined ? "" : String(field.value)}
                      disabled={restokMutation.isPending}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D+/g, "");
                        field.onChange(digits ? Number.parseInt(digits, 10) : undefined);
                      }}
                    />
                  )}
                />
                {errors.qty ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {errors.qty.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="restok-ket">Keterangan (opsional)</Label>
              <Input
                id="restok-ket"
                placeholder="Contoh: 2 slop cup 16oz dari gudang…"
                disabled={restokMutation.isPending}
                {...register("keterangan")}
              />
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto"
              disabled={stocks.length === 0 || restokMutation.isPending}
            >
              {restokMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Menyimpan…
                </>
              ) : (
                <>
                  <PackagePlus className="size-4" aria-hidden="true" />
                  Simpan Restok Cup
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
