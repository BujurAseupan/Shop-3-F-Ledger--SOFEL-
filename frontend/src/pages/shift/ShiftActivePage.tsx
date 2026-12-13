import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  Coffee,
  CreditCard,
  CupSoda,
  Lock,
  MapPin,
  Package,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { getActiveShiftApi, getShiftSummaryApi } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate, formatRupiah, formatTime } from "@/lib/format";
import { LOKASI_LABELS } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { OpenShiftCard } from "@/pages/shift/OpenShiftCard";
import { TallySalesTab } from "@/pages/shift/TallySalesTab";
import { NoncashTab } from "@/pages/shift/NoncashTab";
import { DrawerExpenseTab } from "@/pages/shift/DrawerExpenseTab";
import { JneDepositTab } from "@/pages/shift/JneDepositTab";
import { CupStockTab } from "@/pages/shift/CupStockTab";
import { CloseShiftModal } from "@/pages/shift/CloseShiftModal";
import { ShiftActivityCard } from "@/components/shared/ActivityTable";

export function ShiftActivePage() {
  const { user } = useAuth();
  const [closeModalOpen, setCloseModalOpen] = useState(false);

  const activeShiftQuery = useQuery({
    queryKey: ["shift", "aktif"],
    queryFn: getActiveShiftApi,
  });

  const shift = activeShiftQuery.data ?? null;

  const summaryQuery = useQuery({
    queryKey: ["shift", shift?.id, "ringkasan"],
    queryFn: () => getShiftSummaryApi(shift!.id),
    enabled: Boolean(shift?.id),
  });

  const summary = summaryQuery.data;
  const isAdmin = user?.role === "admin";

  if (activeShiftQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!shift) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Laci Hari Ini"
          description="Laci dipakai bersama semua karyawan. Buka laci sekali di awal hari, lalu semua karyawan mencatat ke laci yang sama."
        />
        <OpenShiftCard />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Laci Hari Ini #${shift.id}`}
        description="Dipakai bersama semua karyawan yang bertugas. Siapa pun boleh mencatat dan menutup laci di akhir hari."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                void activeShiftQuery.refetch();
                void summaryQuery.refetch();
              }}
              aria-label="Muat ulang ringkasan shift"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Muat Ulang</span>
            </Button>
            <Button
              size="lg"
              onClick={() => setCloseModalOpen(true)}
            >
              <Lock className="size-4" aria-hidden="true" />
              Tutup Laci
            </Button>
          </div>
        }
      />

      {/* Shift Status & Live Summary Card */}
      <Card className="overflow-hidden border-[#1B4332]/20">
        <div className="bg-[#1B4332] px-5 py-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge className="bg-white/15 text-white border-white/20">
                Status: Buka
              </Badge>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <MapPin className="size-4 text-emerald-200" aria-hidden="true" />
                {LOKASI_LABELS[shift.lokasi]}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-100/90">
                <Calendar className="size-3.5" aria-hidden="true" />
                {formatDate(shift.tanggal)} · dibuka {formatTime(shift.dibuka_at)}
              </span>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-emerald-100/80">
                Modal Awal Laci
              </p>
              <p className="text-base font-extrabold tabular-nums">
                {formatRupiah(shift.modal_awal)}
              </p>
            </div>
          </div>
        </div>

        <CardContent className="pt-4">
          {summaryQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : summary ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3">
                  <p className="text-xs text-[#64748B]">Total Penjualan</p>
                  <p className="mt-1 text-base font-bold text-[#0F172A] tabular-nums">
                    {formatRupiah(summary.penjualan)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3">
                  <p className="text-xs text-[#64748B]">Nontunai</p>
                  <p className="mt-1 text-base font-bold text-[#0F172A] tabular-nums">
                    {formatRupiah(summary.nontunai)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3">
                  <p className="text-xs text-[#64748B]">Penjualan Tunai</p>
                  <p className="mt-1 text-base font-bold text-[#15803D] tabular-nums">
                    {formatRupiah(summary.penjualan_tunai)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3">
                  <p className="text-xs text-[#64748B]">Uang JNE Tunai</p>
                  <p className="mt-1 text-base font-bold text-[#0F172A] tabular-nums">
                    {formatRupiah(summary.jne_tunai)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3 col-span-2 sm:col-span-1">
                  <p className="text-xs text-[#64748B]">Belanja Laci</p>
                  <p className="mt-1 text-base font-bold text-[#DC2626] tabular-nums">
                    {formatRupiah(summary.pengeluaran_laci)}
                  </p>
                </div>
              </div>

              {/* Angka laci seharusnya hanya ditampilkan ke admin selama laci buka */}
              {isAdmin && summary.laci_seharusnya !== null ? (
                <div className="flex items-center justify-between rounded-xl border border-[#1B4332]/20 bg-[#E8F5EE] px-4 py-2.5 text-sm">
                  <span className="font-medium text-[#1B4332]">
                    Posisi Laci Seharusnya (sebelum setoran · khusus Admin)
                  </span>
                  <span className="font-extrabold text-[#1B4332] tabular-nums">
                    {formatRupiah(summary.laci_seharusnya)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <ShiftActivityCard shiftId={shift.id} />

      {/* 5 Work Tabs */}
      <Tabs defaultValue="tally" className="w-full">
        <TabsList className="flex w-full overflow-x-auto justify-start sm:grid sm:grid-cols-5">
          <TabsTrigger value="tally" className="min-h-11 shrink-0">
            <Coffee className="size-4" aria-hidden="true" />
            <span>Tally</span>
          </TabsTrigger>
          <TabsTrigger value="noncash" className="min-h-11 shrink-0">
            <CreditCard className="size-4" aria-hidden="true" />
            <span>Penyesuaian Nontunai</span>
          </TabsTrigger>
          <TabsTrigger value="expenses" className="min-h-11 shrink-0">
            <Wallet className="size-4" aria-hidden="true" />
            <span>Belanja Laci</span>
          </TabsTrigger>
          <TabsTrigger value="jne" className="min-h-11 shrink-0">
            <Package className="size-4" aria-hidden="true" />
            <span>Uang JNE</span>
          </TabsTrigger>
          <TabsTrigger value="cups" className="min-h-11 shrink-0">
            <CupSoda className="size-4" aria-hidden="true" />
            <span>Stok Cup</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tally">
          <TallySalesTab shift={shift} />
        </TabsContent>
        <TabsContent value="noncash">
          <NoncashTab shift={shift} />
        </TabsContent>
        <TabsContent value="expenses">
          <DrawerExpenseTab shift={shift} />
        </TabsContent>
        <TabsContent value="jne">
          <JneDepositTab shift={shift} />
        </TabsContent>
        <TabsContent value="cups">
          <CupStockTab />
        </TabsContent>
      </Tabs>

      <CloseShiftModal
        shift={shift}
        open={closeModalOpen}
        onOpenChange={setCloseModalOpen}
        onFinished={() => {
          void activeShiftQuery.refetch();
        }}
      />
    </div>
  );
}
