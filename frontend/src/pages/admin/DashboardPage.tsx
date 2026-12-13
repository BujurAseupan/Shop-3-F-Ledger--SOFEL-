import { useMemo, useState } from "react";
import { ActivityTable } from "@/components/shared/ActivityTable";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Coffee,
  Package,
  RefreshCw,
  Scale,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  getDailyReportApi,
  getKasUtamaReportApi,
  getPeriodReportApi,
} from "@/lib/api";
import {
  daysAgoISODate,
  daysBetween,
  firstDayOfMonthISODate,
  formatCompactRupiah,
  formatDate,
  formatNumber,
  formatRupiah,
  formatRupiahSigned,
  formatShortDate,
  todayISODate,
} from "@/lib/format";
import {
  EXPENSE_KATEGORI_LABELS,
  LOKASI_LABELS,
  NONCASH_METODE_LABELS,
  SHIFT_STATUS_LABELS,
  type ExpenseKategori,
  type NoncashMetode,
} from "@/types/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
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

const TOP_MENU_COLORS = [
  "#1B4332", // Matcha Deep
  "#0284C7", // Sky Blue
  "#D97706", // Amber
  "#7C3AED", // Violet
  "#0D9488", // Teal
  "#E11D48", // Rose
  "#EA580C", // Orange
  "#2563EB", // Royal Blue
  "#16A34A", // Emerald
  "#DB2777", // Pink
];

const CATEGORY_BAR_COLORS = [
  "#0284C7", // Sky Blue
  "#1B4332", // Matcha Deep
  "#D97706", // Amber
  "#7C3AED", // Violet
  "#E11D48", // Rose
  "#0D9488", // Teal
  "#EA580C", // Orange
];

const NONCASH_METODE_COLORS: Record<string, string> = {
  qris: "#0284C7",     // Biru QRIS
  gofood: "#16A34A",   // Hijau GoFood
  grabfood: "#EA580C", // Oranye GrabFood
};

const EXPENSE_KATEGORI_COLORS: Record<string, string> = {
  bahan_baku: "#E11D48",  // Merah Rose
  es_batu: "#0284C7",     // Biru Es
  galon: "#0D9488",       // Teal Air
  operasional: "#D97706", // Kuning Amber
  gaji: "#7C3AED",        // Ungu Violet
  tak_terduga: "#EA580C", // Oranye
};

const FALLBACK_PIE_COLORS = [
  "#0284C7",
  "#E11D48",
  "#D97706",
  "#7C3AED",
  "#0D9488",
  "#EA580C",
  "#16A34A",
];

function formatTooltipRupiah(value: unknown): string {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isNaN(num) ? String(value ?? "-") : formatRupiah(num);
}

export function DashboardPage() {
  const today = todayISODate();
  const [mode, setMode] = useState<"harian" | "periode">("harian");
  const [tanggal, setTanggal] = useState(today);
  const [mulai, setMulai] = useState(daysAgoISODate(6));
  const [selesai, setSelesai] = useState(today);

  // Filter mandiri untuk panel Arus Kas Utama (kosong = seluruh waktu)
  const [kasMulai, setKasMulai] = useState("");
  const [kasSelesai, setKasSelesai] = useState("");

  const rangeDays = mode === "periode" ? daysBetween(mulai, selesai) : 0;
  const periodError =
    mode === "periode"
      ? !mulai || !selesai
        ? "Tanggal mulai dan selesai wajib diisi"
        : selesai < mulai
          ? "Tanggal selesai harus sama dengan atau setelah tanggal mulai"
          : rangeDays > 366
            ? "Rentang periode maksimal 366 hari (1 tahun)"
            : null
      : null;

  const kasError =
    kasMulai && kasSelesai && kasSelesai < kasMulai
      ? "Tanggal selesai kas utama harus >= mulai"
      : null;

  const reportQuery = useQuery({
    queryKey:
      mode === "harian"
        ? ["reports", "harian", tanggal]
        : ["reports", "periode", mulai, selesai],
    queryFn: () =>
      mode === "harian"
        ? getDailyReportApi(tanggal)
        : getPeriodReportApi(mulai, selesai, 10),
    enabled: mode === "harian" ? Boolean(tanggal) : !periodError,
  });

  const kasQuery = useQuery({
    queryKey: ["reports", "kas-utama", kasMulai, kasSelesai],
    queryFn: () =>
      getKasUtamaReportApi({
        mulai: kasMulai || undefined,
        selesai: kasSelesai || undefined,
      }),
    enabled: !kasError,
  });

  const report = reportQuery.data;
  const kasUtama = kasQuery.data;

  const nontunaiPieData = useMemo(() => {
    if (!report) return [];
    return Object.entries(report.fnb.nontunai_per_metode)
      .filter(([, val]) => val > 0)
      .map(([key, value], idx) => ({
        key,
        name: NONCASH_METODE_LABELS[key as NoncashMetode] ?? key.toUpperCase(),
        value,
        color:
          NONCASH_METODE_COLORS[key] ??
          FALLBACK_PIE_COLORS[idx % FALLBACK_PIE_COLORS.length],
      }));
  }, [report]);

  const expensePieData = useMemo(() => {
    if (!report) return [];
    return Object.entries(report.pengeluaran.per_kategori)
      .filter(([, val]) => val > 0)
      .map(([key, value], idx) => ({
        key,
        name: EXPENSE_KATEGORI_LABELS[key as ExpenseKategori] ?? key,
        value,
        color:
          EXPENSE_KATEGORI_COLORS[key] ??
          FALLBACK_PIE_COLORS[idx % FALLBACK_PIE_COLORS.length],
      }));
  }, [report]);

  const perHariData = useMemo(() => {
    if (!report) return [];
    return report.per_hari.map((row) => ({
      ...row,
      label: formatShortDate(row.tanggal),
    }));
  }, [report]);

  const topMenuData = useMemo(() => {
    if (!report) return [];
    return report.fnb.menu_terlaris.map((m) => ({
      ...m,
      shortName: m.nama.length > 18 ? `${m.nama.slice(0, 17)}…` : m.nama,
    }));
  }, [report]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard & Laporan"
        description="Ringkasan penjualan FnB, komisi JNE, pengeluaran, laba bersih, dan arus kas utama Toko 3 F."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              void reportQuery.refetch();
              void kasQuery.refetch();
            }}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Muat Ulang
          </Button>
        }
      />

      {/* Mode & Date Filter Bar */}
      <Card>
        <CardContent className="pt-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="inline-flex rounded-xl border border-[#E4EAE6] bg-[#F1F5F3] p-1 self-start">
              <button
                type="button"
                onClick={() => setMode("harian")}
                className={cn(
                  "min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer",
                  mode === "harian"
                    ? "bg-white text-[#1B4332] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                Harian
              </button>
              <button
                type="button"
                onClick={() => setMode("periode")}
                className={cn(
                  "min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer",
                  mode === "periode"
                    ? "bg-white text-[#1B4332] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                Periode
              </button>
            </div>

            {mode === "harian" ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor="rep-tanggal">Tanggal Laporan</Label>
                  <Input
                    id="rep-tanggal"
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-44"
                  />
                </div>
                <Button
                  variant="secondary"
                  onClick={() => setTanggal(todayISODate())}
                >
                  Hari Ini
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor="rep-mulai">Mulai</Label>
                  <Input
                    id="rep-mulai"
                    type="date"
                    value={mulai}
                    onChange={(e) => setMulai(e.target.value)}
                    className="w-40"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rep-selesai">Selesai</Label>
                  <Input
                    id="rep-selesai"
                    type="date"
                    value={selesai}
                    onChange={(e) => setSelesai(e.target.value)}
                    className="w-40"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setMulai(daysAgoISODate(6));
                      setSelesai(todayISODate());
                    }}
                  >
                    7 Hari
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setMulai(firstDayOfMonthISODate());
                      setSelesai(todayISODate());
                    }}
                  >
                    Bulan Ini
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setMulai(daysAgoISODate(29));
                      setSelesai(todayISODate());
                    }}
                  >
                    30 Hari
                  </Button>
                </div>
              </div>
            )}
          </div>

          {periodError ? (
            <Alert variant="destructive" className="mt-4">
              <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              <AlertDescription>{periodError}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      {/* KPI Cards */}
      {reportQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  <span>Penjualan FnB</span>
                  <Coffee className="size-4 text-[#1B4332]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#0F172A] tabular-nums">
                  {formatRupiah(report.fnb.penjualan)}
                </p>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  {formatNumber(report.fnb.cup_terjual)} cup · Tunai {formatRupiah(report.fnb.penjualan_tunai)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  <span>Laba Kotor FnB</span>
                  <TrendingUp className="size-4 text-[#15803D]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#15803D] tabular-nums">
                  {formatRupiah(report.fnb.laba_kotor)}
                </p>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  HPP: {formatRupiah(report.fnb.hpp)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  <span>Komisi JNE</span>
                  <Package className="size-4 text-[#1B4332]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#1B4332] tabular-nums">
                  {formatRupiah(report.ekspedisi.komisi_toko)}
                </p>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  Uang masuk: {formatRupiah(report.ekspedisi.uang_masuk)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  <span>Total Pengeluaran</span>
                  <Wallet className="size-4 text-[#DC2626]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#DC2626] tabular-nums">
                  {formatRupiah(report.pengeluaran.total)}
                </p>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  Laci {formatRupiah(report.pengeluaran.per_sumber_dana.laci ?? 0)} · Kas {formatRupiah(report.pengeluaran.per_sumber_dana.kas_utama ?? 0)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                  Belanja bahan {formatRupiah(report.pengeluaran.belanja_bahan ?? 0)} (sudah masuk HPP, tidak mengurangi laba lagi)
                </p>
              </CardContent>
            </Card>

            <Card className="border-[#1B4332]/25 bg-[#E8F5EE]/40">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#1B4332]">
                  <span>Laba Bersih</span>
                  <TrendingUp className="size-4 text-[#1B4332]" aria-hidden="true" />
                </div>
                <p
                  className={cn(
                    "mt-2 text-2xl font-extrabold tabular-nums",
                    report.laba_per_lini.laba_bersih < 0
                      ? "text-[#DC2626]"
                      : "text-[#1B4332]"
                  )}
                >
                  {formatRupiah(report.laba_per_lini.laba_bersih)}
                </p>
                <p className="mt-1 text-xs text-[#475569] tabular-nums">
                  FnB {formatRupiah(report.laba_per_lini.fnb.laba)} · JNE {formatRupiah(report.laba_per_lini.ekspedisi.laba)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  <span>Total Selisih Laci</span>
                  <Scale className="size-4 text-[#64748B]" aria-hidden="true" />
                </div>
                <p
                  className={cn(
                    "mt-2 text-2xl font-extrabold tabular-nums",
                    report.kas.total_selisih_laci < 0
                      ? "text-[#DC2626]"
                      : "text-[#15803D]"
                  )}
                >
                  {report.kas.total_selisih_laci === 0
                    ? "Rp0"
                    : formatRupiahSigned(report.kas.total_selisih_laci)}
                </p>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  Setoran tunai: {formatRupiah(report.kas.total_setoran_tunai)}
                </p>
              </CardContent>
            </Card>

            <Card className="sm:col-span-2">
              <CardContent className="pt-5 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
                    <Clock className="size-4 text-[#D97706]" aria-hidden="true" />
                    <span>Shift Belum Ditutup</span>
                  </div>
                  <p
                    className={cn(
                      "mt-2 text-2xl font-extrabold tabular-nums",
                      report.kas.shift_belum_ditutup > 0
                        ? "text-[#D97706]"
                        : "text-[#15803D]"
                    )}
                  >
                    {formatNumber(report.kas.shift_belum_ditutup)}{" "}
                    <span className="text-sm font-medium text-[#64748B]">
                      dari {formatNumber(report.kas.jumlah_shift)} shift
                    </span>
                  </p>
                </div>
                <Badge
                  variant={report.kas.shift_belum_ditutup > 0 ? "warning" : "positive"}
                >
                  {report.kas.shift_belum_ditutup > 0
                    ? "Masih Ada Shift Buka"
                    : "Semua Shift Ditutup"}
                </Badge>
              </CardContent>
            </Card>
          </div>

          {/* Trend Chart (Mode Periode) */}
          {mode === "periode" ? (
            <Card>
              <CardHeader>
                <CardTitle>Tren Harian ({formatDate(report.mulai)} – {formatDate(report.selesai)})</CardTitle>
                <CardDescription>
                  Perbandingan penjualan FnB, laba kotor, dan total pengeluaran per hari.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {perHariData.length === 0 ? (
                  <EmptyState
                    icon={<TrendingUp className="size-5" aria-hidden="true" />}
                    title="Belum ada data transaksi pada periode ini"
                  />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={perHariData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradPenjualan" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0284C7" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="gradLaba" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#15803D" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#15803D" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE6" />
                        <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748B" }} />
                        <YAxis
                          tickFormatter={(v) => formatCompactRupiah(Number(v))}
                          tick={{ fontSize: 12, fill: "#64748B" }}
                          width={70}
                        />
                        <Tooltip
                          formatter={(value, name) => [
                            formatTooltipRupiah(value),
                            name === "penjualan"
                              ? "Penjualan"
                              : name === "laba_kotor"
                                ? "Laba Kotor"
                                : "Pengeluaran",
                          ]}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#E4EAE6",
                            fontSize: 12,
                          }}
                        />
                        <Legend
                          formatter={(v) =>
                            v === "penjualan"
                              ? "Penjualan"
                              : v === "laba_kotor"
                                ? "Laba Kotor"
                                : "Pengeluaran"
                          }
                        />
                        <Area
                          type="monotone"
                          dataKey="penjualan"
                          stroke="#0284C7"
                          strokeWidth={2.2}
                          fill="url(#gradPenjualan)"
                        />
                        <Area
                          type="monotone"
                          dataKey="laba_kotor"
                          stroke="#15803D"
                          strokeWidth={2}
                          fill="url(#gradLaba)"
                        />
                        <Area
                          type="monotone"
                          dataKey="pengeluaran"
                          stroke="#DC2626"
                          strokeWidth={2}
                          fill="transparent"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {/* Bar Charts Row: Menu Terlaris + Per Kategori */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Menu Terlaris (Top 10)</CardTitle>
                <CardDescription>Berdasarkan jumlah cup terjual.</CardDescription>
              </CardHeader>
              <CardContent>
                {topMenuData.length === 0 ? (
                  <EmptyState
                    icon={<Coffee className="size-5" aria-hidden="true" />}
                    title="Belum ada penjualan menu"
                  />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={topMenuData}
                        layout="vertical"
                        margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE6" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 12, fill: "#64748B" }} />
                        <YAxis
                          type="category"
                          dataKey="shortName"
                          width={140}
                          interval={0}
                          tick={{ fontSize: 12, fill: "#334155" }}
                        />
                        <Tooltip
                          formatter={(value, _name, item) => {
                            const payload = item?.payload as { penjualan?: number; nama?: string } | undefined;
                            return [
                              `${formatNumber(Number(value))} cup (${formatRupiah(payload?.penjualan)})`,
                              payload?.nama ?? "Terjual",
                            ];
                          }}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#E4EAE6",
                            fontSize: 12,
                          }}
                        />
                        <Bar dataKey="qty" radius={[0, 6, 6, 0]} maxBarSize={24}>
                          {topMenuData.map((entry, idx) => (
                            <Cell
                              key={entry.menu_item_id}
                              fill={TOP_MENU_COLORS[idx % TOP_MENU_COLORS.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Penjualan per Kategori</CardTitle>
                <CardDescription>Total omzet rupiah berdasarkan kategori menu.</CardDescription>
              </CardHeader>
              <CardContent>
                {report.fnb.per_kategori.length === 0 ? (
                  <EmptyState
                    icon={<Coffee className="size-5" aria-hidden="true" />}
                    title="Belum ada data kategori"
                  />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={report.fnb.per_kategori}
                        margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE6" vertical={false} />
                        <XAxis dataKey="kategori" tick={{ fontSize: 12, fill: "#334155" }} />
                        <YAxis
                          tickFormatter={(v) => formatCompactRupiah(Number(v))}
                          tick={{ fontSize: 12, fill: "#64748B" }}
                          width={70}
                        />
                        <Tooltip
                          formatter={(value, _name, item) => {
                            const payload = item?.payload as { cup?: number } | undefined;
                            return [
                              `${formatTooltipRupiah(value)} (${formatNumber(payload?.cup)} cup)`,
                              "Penjualan",
                            ];
                          }}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#E4EAE6",
                            fontSize: 12,
                          }}
                        />
                        <Bar dataKey="penjualan" radius={[6, 6, 0, 0]} maxBarSize={52}>
                          {report.fnb.per_kategori.map((entry, idx) => (
                            <Cell
                              key={entry.kategori}
                              fill={CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Donut Charts Row: Nontunai per Metode + Pengeluaran per Kategori */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Nontunai per Metode</CardTitle>
                <CardDescription>
                  Total nontunai: <strong className="tabular-nums">{formatRupiah(report.fnb.nontunai)}</strong>
                </CardDescription>
              </CardHeader>
              <CardContent>
                {nontunaiPieData.length === 0 ? (
                  <EmptyState
                    icon={<Wallet className="size-5" aria-hidden="true" />}
                    title="Belum ada pembayaran nontunai"
                  />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={nontunaiPieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={88}
                          paddingAngle={3}
                        >
                          {nontunaiPieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => formatTooltipRupiah(value)}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#E4EAE6",
                            fontSize: 12,
                          }}
                        />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pengeluaran per Kategori</CardTitle>
                <CardDescription>
                  Total pengeluaran: <strong className="tabular-nums">{formatRupiah(report.pengeluaran.total)}</strong>
                </CardDescription>
              </CardHeader>
              <CardContent>
                {expensePieData.length === 0 ? (
                  <EmptyState
                    icon={<Wallet className="size-5" aria-hidden="true" />}
                    title="Belum ada pengeluaran"
                  />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={expensePieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={88}
                          paddingAngle={3}
                        >
                          {expensePieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => formatTooltipRupiah(value)}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#E4EAE6",
                            fontSize: 12,
                          }}
                        />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}

      {/* Panel Arus Kas Utama */}
      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <CardTitle>Arus Kas Utama (Pemilik)</CardTitle>
            <CardDescription>
              Arus masuk dari setoran tunai shift, nontunai FnB, & JNE QRIS dikurangi pengeluaran kas utama dan setoran ke JNE.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="kas-mulai" className="text-xs">Mulai</Label>
              <Input
                id="kas-mulai"
                type="date"
                value={kasMulai}
                onChange={(e) => setKasMulai(e.target.value)}
                className="h-9 w-36 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="kas-selesai" className="text-xs">Selesai</Label>
              <Input
                id="kas-selesai"
                type="date"
                value={kasSelesai}
                onChange={(e) => setKasSelesai(e.target.value)}
                className="h-9 w-36 text-xs"
              />
            </div>
            {(kasMulai || kasSelesai) ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setKasMulai("");
                  setKasSelesai("");
                }}
              >
                Semua Waktu
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {kasError ? (
            <Alert variant="destructive">
              <AlertDescription>{kasError}</AlertDescription>
            </Alert>
          ) : kasQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : kasUtama ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Masuk */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5 text-sm tabular-nums">
                <div className="flex items-center gap-2 font-semibold text-[#15803D]">
                  <ArrowDownLeft className="size-4" aria-hidden="true" />
                  <span>Kas Masuk</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#475569]">Setoran Tunai Shift</span>
                  <span className="font-semibold">{formatRupiah(kasUtama.masuk.setoran_tunai_shift)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#475569]">Nontunai FnB</span>
                  <span className="font-semibold">{formatRupiah(kasUtama.masuk.nontunai_fnb)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#475569]">Uang JNE QRIS</span>
                  <span className="font-semibold">{formatRupiah(kasUtama.masuk.jne_qris)}</span>
                </div>
                <div className="border-t border-emerald-200 pt-2 flex justify-between font-bold text-[#15803D]">
                  <span>Total Masuk</span>
                  <span>{formatRupiah(kasUtama.masuk.total)}</span>
                </div>
              </div>

              {/* Keluar */}
              <div className="rounded-xl border border-red-200 bg-red-50/40 p-4 space-y-2.5 text-sm tabular-nums">
                <div className="flex items-center gap-2 font-semibold text-[#DC2626]">
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                  <span>Kas Keluar</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#475569]">Pengeluaran Kas Utama</span>
                  <span className="font-semibold">{formatRupiah(kasUtama.keluar.pengeluaran_kas_utama)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#475569]">Setoran ke JNE</span>
                  <span className="font-semibold">{formatRupiah(kasUtama.keluar.setoran_ke_jne)}</span>
                </div>
                <div className="border-t border-red-200 pt-2 flex justify-between font-bold text-[#DC2626]">
                  <span>Total Keluar</span>
                  <span>{formatRupiah(kasUtama.keluar.total)}</span>
                </div>
              </div>

              {/* Saldo */}
              <div className="flex flex-col justify-between rounded-xl border border-[#1B4332]/25 bg-[#E8F5EE]/60 p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#1B4332]">
                    Saldo Arus Kas Utama
                  </p>
                  <p
                    className={cn(
                      "mt-2 text-3xl font-extrabold tabular-nums",
                      kasUtama.saldo < 0 ? "text-[#DC2626]" : "text-[#1B4332]"
                    )}
                  >
                    {formatRupiah(kasUtama.saldo)}
                  </p>
                </div>
                <p className="mt-3 text-xs text-[#475569]">
                  {kasUtama.mulai || kasUtama.selesai
                    ? `Rentang: ${kasUtama.mulai ? formatDate(kasUtama.mulai) : "Awal"} s.d. ${kasUtama.selesai ? formatDate(kasUtama.selesai) : "Sekarang"}`
                    : "Akumulasi seluruh waktu"}
                </p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Shifts Table in Selected Period */}
      {report ? (
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan Laci Periode Terpilih</CardTitle>
            <CardDescription>
              {formatDate(report.mulai)}
              {report.mulai !== report.selesai ? ` – ${formatDate(report.selesai)}` : ""} ({report.shifts.length} sesi laci)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {report.shifts.length === 0 ? (
              <EmptyState
                icon={<Clock className="size-5" aria-hidden="true" />}
                title="Tidak ada shift pada periode ini"
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Shift</TableHead>
                    <TableHead>Karyawan</TableHead>
                    <TableHead>Lokasi</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Setoran Tunai</TableHead>
                    <TableHead className="text-right">Selisih</TableHead>
                    <TableHead>Alasan Selisih</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.shifts.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <p className="font-semibold">#{s.id}</p>
                        <p className="text-xs text-[#64748B]">{formatDate(s.tanggal)}</p>
                      </TableCell>
                      <TableCell className="font-medium">{s.karyawan}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{LOKASI_LABELS[s.lokasi]}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={s.status === "buka" ? "default" : "secondary"}>
                          {SHIFT_STATUS_LABELS[s.status]}
                        </Badge>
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
                      <TableCell className="max-w-xs text-xs text-[#475569] break-words">
                        {s.alasan_selisih || (
                          s.status === "tutup" && (s.selisih ?? 0) !== 0 ? (
                            <Badge variant="warning">Belum diisi</Badge>
                          ) : (
                            "-"
                          )
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {report ? (
        <Card>
          <CardHeader>
            <CardTitle>Aktivitas per Karyawan</CardTitle>
            <CardDescription>
              Laci dipakai bersama, jadi selisih adalah tanggung jawab bersama. Tabel ini menunjukkan
              siapa menginput apa pada periode terpilih (hanya transaksi aktif).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityTable rows={report.aktivitas_karyawan ?? []} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
