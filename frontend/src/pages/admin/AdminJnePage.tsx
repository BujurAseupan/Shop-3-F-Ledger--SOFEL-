import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Ban, Loader2, Package, Plus, Send } from "lucide-react";
import {
  createRemittanceApi,
  getJneKewajibanApi,
  listDepositsApi,
  listRemittancesApi,
  listShiftsApi,
  voidDepositApi,
  voidRemittanceApi,
} from "@/lib/api";
import { useUsersMap } from "@/hooks/useLookupMaps";
import { formatDate, formatRupiah, todayISODate } from "@/lib/format";
import type { DepositOut, RemittanceOut } from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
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
import { RupiahInput } from "@/components/shared/RupiahInput";
import { VoidModal } from "@/components/shared/VoidModal";
import { EmptyState } from "@/components/shared/EmptyState";

const remittanceSchema = z.object({
  nominal: z
    .number({ error: "Nominal setoran wajib diisi" })
    .int("Harus bilangan bulat")
    .gt(0, "Nominal harus lebih dari Rp0"),
  tanggal: z.string().min(1, "Tanggal wajib diisi"),
  bukti: z.string().max(500, "Maksimal 500 karakter").optional(),
});

type RemittanceValues = z.infer<typeof remittanceSchema>;

export function AdminJnePage() {
  const queryClient = useQueryClient();
  const { map: usersMap } = useUsersMap(true);

  const [sampaiKewajiban, setSampaiKewajiban] = useState("");
  const [mulai, setMulai] = useState("");
  const [selesai, setSelesai] = useState("");
  const [showVoidDeposits, setShowVoidDeposits] = useState(false);
  const [showVoidRemittances, setShowVoidRemittances] = useState(false);

  const [voidDepositTarget, setVoidDepositTarget] = useState<DepositOut | null>(null);
  const [voidRemitTarget, setVoidRemitTarget] = useState<RemittanceOut | null>(null);

  const openShiftsQuery = useQuery({
    queryKey: ["shifts", "open-ids"],
    queryFn: () => listShiftsApi({ status: "buka", limit: 200 }),
  });

  const openShiftIds = new Set((openShiftsQuery.data ?? []).map((s) => s.id));

  const kewajibanQuery = useQuery({
    queryKey: ["jne", "kewajiban", sampaiKewajiban],
    queryFn: () => getJneKewajibanApi(sampaiKewajiban || undefined),
  });

  const depositsQuery = useQuery({
    queryKey: ["jne", "deposits", { mulai, selesai, showVoidDeposits }],
    queryFn: () =>
      listDepositsApi({
        mulai: mulai || undefined,
        selesai: selesai || undefined,
        termasuk_void: showVoidDeposits,
        limit: 200,
      }),
  });

  const remittancesQuery = useQuery({
    queryKey: ["jne", "remittances", { mulai, selesai, showVoidRemittances }],
    queryFn: () =>
      listRemittancesApi({
        mulai: mulai || undefined,
        selesai: selesai || undefined,
        termasuk_void: showVoidRemittances,
      }),
  });

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RemittanceValues>({
    resolver: zodResolver(remittanceSchema),
    defaultValues: {
      nominal: undefined as unknown as number,
      tanggal: todayISODate(),
      bukti: "",
    },
  });

  const createRemitMutation = useMutation({
    mutationFn: (values: RemittanceValues) =>
      createRemittanceApi({
        nominal: values.nominal,
        tanggal: values.tanggal,
        bukti: values.bukti?.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(`Setoran ke JNE ${formatRupiah(created.nominal)} dicatat`);
      reset({
        nominal: undefined as unknown as number,
        tanggal: todayISODate(),
        bukti: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["jne"] });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });

  const voidDepositMutation = useMutation({
    mutationFn: ({ id, alasan }: { id: number; alasan: string }) =>
      voidDepositApi(id, { alasan }),
    onSuccess: () => {
      toast.success("Uang JNE masuk berhasil di-void");
      setVoidDepositTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["jne"] });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });

  const voidRemitMutation = useMutation({
    mutationFn: ({ id, alasan }: { id: number; alasan: string }) =>
      voidRemittanceApi(id, { alasan }),
    onSuccess: () => {
      toast.success("Setoran ke JNE berhasil di-void");
      setVoidRemitTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["jne"] });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });

  const kw = kewajibanQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ekspedisi JNE"
        description="Pantau kewajiban titipan JNE, riwayat uang JNE masuk, dan catat setoran transfer ke pihak JNE."
      />

      {/* Kewajiban Summary Cards */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Ringkasan Kewajiban JNE</CardTitle>
            <CardDescription>
              Sisa kewajiban = (Uang Masuk − Komisi Toko) − Sudah Disetor.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="jne-sampai" className="text-xs whitespace-nowrap">
              Sampai Tanggal:
            </Label>
            <Input
              id="jne-sampai"
              type="date"
              value={sampaiKewajiban}
              onChange={(e) => setSampaiKewajiban(e.target.value)}
              className="h-9 w-40 text-xs"
            />
            {sampaiKewajiban ? (
              <Button variant="ghost" size="sm" onClick={() => setSampaiKewajiban("")}>
                Reset
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {kewajibanQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          ) : kw ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5 tabular-nums">
              <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3.5">
                <p className="text-xs text-[#64748B]">Uang Masuk</p>
                <p className="mt-1 text-lg font-extrabold text-[#0F172A]">
                  {formatRupiah(kw.uang_masuk)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3.5">
                <p className="text-xs text-[#64748B]">Komisi Toko</p>
                <p className="mt-1 text-lg font-extrabold text-[#15803D]">
                  {formatRupiah(kw.komisi_toko)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3.5">
                <p className="text-xs text-[#64748B]">Titipan JNE</p>
                <p className="mt-1 text-lg font-extrabold text-[#0F172A]">
                  {formatRupiah(kw.titipan_jne)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3.5">
                <p className="text-xs text-[#64748B]">Sudah Disetor</p>
                <p className="mt-1 text-lg font-extrabold text-[#1B4332]">
                  {formatRupiah(kw.sudah_disetor)}
                </p>
              </div>
              <div
                className={cn(
                  "col-span-2 lg:col-span-1 rounded-xl border p-3.5",
                  kw.sisa_kewajiban > 0
                    ? "border-amber-200 bg-amber-50/70"
                    : "border-emerald-200 bg-emerald-50/60"
                )}
              >
                <p className="text-xs font-semibold text-[#475569]">Sisa Kewajiban</p>
                <p
                  className={cn(
                    "mt-1 text-lg font-extrabold",
                    kw.sisa_kewajiban > 0 ? "text-[#D97706]" : "text-[#15803D]"
                  )}
                >
                  {formatRupiah(kw.sisa_kewajiban)}
                </p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Date Filter for Tables */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="jne-f-mulai" className="text-xs">Filter Mulai</Label>
          <Input
            id="jne-f-mulai"
            type="date"
            value={mulai}
            onChange={(e) => setMulai(e.target.value)}
            className="h-9 w-40 text-xs"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="jne-f-selesai" className="text-xs">Filter Selesai</Label>
          <Input
            id="jne-f-selesai"
            type="date"
            value={selesai}
            onChange={(e) => setSelesai(e.target.value)}
            className="h-9 w-40 text-xs"
          />
        </div>
        {(mulai || selesai) ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setMulai("");
              setSelesai("");
            }}
          >
            Reset Tanggal
          </Button>
        ) : null}
      </div>

      {/* Tabs: Deposits & Remittances */}
      <Tabs defaultValue="deposits">
        <TabsList>
          <TabsTrigger value="deposits">
            <Package className="size-4" aria-hidden="true" />
            Uang JNE Masuk
          </TabsTrigger>
          <TabsTrigger value="remittances">
            <Send className="size-4" aria-hidden="true" />
            Setoran ke JNE
          </TabsTrigger>
        </TabsList>

        <TabsContent value="deposits">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base">Daftar Uang JNE Masuk</CardTitle>
              <div className="flex items-center gap-2">
                <Switch
                  id="admin-dep-void"
                  checked={showVoidDeposits}
                  onCheckedChange={setShowVoidDeposits}
                />
                <Label htmlFor="admin-dep-void" className="text-xs text-[#475569] cursor-pointer">
                  Tampilkan Void
                </Label>
              </div>
            </CardHeader>
            <CardContent>
              {depositsQuery.isLoading ? (
                <Skeleton className="h-36 w-full" />
              ) : (depositsQuery.data?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={<Package className="size-5" aria-hidden="true" />}
                  title="Belum ada uang JNE masuk"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Metode</TableHead>
                      <TableHead>Shift</TableHead>
                      <TableHead>Dicatat Oleh</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead className="text-right">Komisi</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {depositsQuery.data?.map((d) => {
                      const isVoid = d.status === "void";
                      const isLockedByClosedShift =
                        d.shift_id !== null && !openShiftIds.has(d.shift_id);
                      const creator = usersMap.get(d.created_by)?.nama ?? `User #${d.created_by}`;
                      return (
                        <TableRow key={d.id} className={cn(isVoid && "bg-red-50/40 text-[#64748B]")}>
                          <TableCell className="whitespace-nowrap">
                            {formatDate(d.tanggal)}
                            {isVoid && d.void_reason ? (
                              <p className="text-xs text-[#DC2626]">{d.void_reason}</p>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {d.metode === "cash" ? "Tunai" : "QRIS"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-[#64748B]">
                            {d.shift_id ? `#${d.shift_id}` : "-"}
                          </TableCell>
                          <TableCell className="text-xs">{creator}</TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-semibold tabular-nums",
                              isVoid && "line-through text-[#64748B]"
                            )}
                          >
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
                            {!isVoid && !isLockedByClosedShift ? (
                              <Button
                                size="sm"
                                variant="destructive-outline"
                                onClick={() => setVoidDepositTarget(d)}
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
        </TabsContent>

        <TabsContent value="remittances" className="space-y-5">
          {/* Form Setoran ke JNE */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Catat Setoran Titipan ke JNE</CardTitle>
              <CardDescription>
                Mengurangi sisa kewajiban JNE dan tercatat sebagai arus keluar kas utama.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSubmit((values) => createRemitMutation.mutate(values))}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="remit-nominal">Nominal Setoran (Rp)</Label>
                    <Controller
                      control={control}
                      name="nominal"
                      render={({ field }) => (
                        <RupiahInput
                          id="remit-nominal"
                          value={field.value}
                          onValueChange={field.onChange}
                          allowZero={false}
                          placeholder="Contoh: 200.000…"
                          disabled={createRemitMutation.isPending}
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
                    <Label htmlFor="remit-tgl">Tanggal Setor</Label>
                    <Input
                      id="remit-tgl"
                      type="date"
                      disabled={createRemitMutation.isPending}
                      {...register("tanggal")}
                    />
                    {errors.tanggal ? (
                      <p className="text-xs font-medium text-[#DC2626]" role="alert">
                        {errors.tanggal.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="remit-bukti">No. Bukti / Catatan Transfer (opsional)</Label>
                    <Input
                      id="remit-bukti"
                      placeholder="Contoh: TRF BCA #12345…"
                      disabled={createRemitMutation.isPending}
                      {...register("bukti")}
                    />
                  </div>
                </div>

                <Button type="submit" disabled={createRemitMutation.isPending}>
                  {createRemitMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Menyimpan…
                    </>
                  ) : (
                    <>
                      <Plus className="size-4" aria-hidden="true" />
                      Simpan Setoran ke JNE
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* List Setoran ke JNE */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base">Riwayat Setoran ke JNE</CardTitle>
              <div className="flex items-center gap-2">
                <Switch
                  id="admin-remit-void"
                  checked={showVoidRemittances}
                  onCheckedChange={setShowVoidRemittances}
                />
                <Label htmlFor="admin-remit-void" className="text-xs text-[#475569] cursor-pointer">
                  Tampilkan Void
                </Label>
              </div>
            </CardHeader>
            <CardContent>
              {remittancesQuery.isLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : (remittancesQuery.data?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={<Send className="size-5" aria-hidden="true" />}
                  title="Belum ada setoran ke JNE"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Bukti / Catatan</TableHead>
                      <TableHead>Dicatat Oleh</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {remittancesQuery.data?.map((r) => {
                      const isVoid = r.status === "void";
                      const creator = usersMap.get(r.created_by)?.nama ?? `User #${r.created_by}`;
                      return (
                        <TableRow key={r.id} className={cn(isVoid && "bg-red-50/40 text-[#64748B]")}>
                          <TableCell className="whitespace-nowrap font-medium">
                            {formatDate(r.tanggal)}
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <p className={cn(isVoid && "line-through")}>{r.bukti || "-"}</p>
                            {isVoid && r.void_reason ? (
                              <p className="text-xs text-[#DC2626]">Alasan: {r.void_reason}</p>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-xs">{creator}</TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-semibold tabular-nums",
                              isVoid && "line-through text-[#64748B]"
                            )}
                          >
                            {formatRupiah(r.nominal)}
                          </TableCell>
                          <TableCell>
                            <Badge variant={isVoid ? "destructive" : "positive"}>
                              {isVoid ? "Void" : "Aktif"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {!isVoid ? (
                              <Button
                                size="sm"
                                variant="destructive-outline"
                                onClick={() => setVoidRemitTarget(r)}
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
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <VoidModal
        open={Boolean(voidDepositTarget)}
        onOpenChange={(open) => !open && setVoidDepositTarget(null)}
        title="Void Uang JNE Masuk"
        itemSummary={
          voidDepositTarget
            ? `JNE ${voidDepositTarget.metode} — ${formatRupiah(voidDepositTarget.nominal)}`
            : undefined
        }
        isPending={voidDepositMutation.isPending}
        onConfirm={async (alasan) => {
          if (!voidDepositTarget) return;
          await voidDepositMutation.mutateAsync({ id: voidDepositTarget.id, alasan });
        }}
      />

      <VoidModal
        open={Boolean(voidRemitTarget)}
        onOpenChange={(open) => !open && setVoidRemitTarget(null)}
        title="Void Setoran ke JNE"
        itemSummary={
          voidRemitTarget
            ? `Setoran tanggal ${formatDate(voidRemitTarget.tanggal)} — ${formatRupiah(voidRemitTarget.nominal)}`
            : undefined
        }
        isPending={voidRemitMutation.isPending}
        onConfirm={async (alasan) => {
          if (!voidRemitTarget) return;
          await voidRemitMutation.mutateAsync({ id: voidRemitTarget.id, alasan });
        }}
      />
    </div>
  );
}
