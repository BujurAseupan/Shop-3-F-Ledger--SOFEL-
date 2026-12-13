import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { getShiftActivityApi } from "@/lib/api";
import { formatRupiah } from "@/lib/format";
import type { AktivitasKaryawan } from "@/types/api";

/** Tabel rekap input per karyawan. Laci dipakai bersama, jadi selisih tidak dibebankan ke
 * satu orang; tabel ini hanya menunjukkan siapa menginput apa. */
export function ActivityTable({ rows }: { rows: AktivitasKaryawan[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-[#64748B]">Belum ada input.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[#E4EAE6] text-left text-xs text-[#64748B]">
            <th className="py-2 pr-3 font-medium">Karyawan</th>
            <th className="py-2 pr-3 text-right font-medium">Input</th>
            <th className="py-2 pr-3 text-right font-medium">Cup</th>
            <th className="py-2 pr-3 text-right font-medium">Penjualan</th>
            <th className="py-2 pr-3 text-right font-medium">Nontunai</th>
            <th className="py-2 pr-3 text-right font-medium">Belanja Laci</th>
            <th className="py-2 text-right font-medium">JNE Tunai</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.user_id} className="border-b border-[#F1F5F3] last:border-0">
              <td className="py-2 pr-3 font-medium text-[#0F172A]">{r.nama}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.jumlah_input}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{r.cup_terjual}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatRupiah(r.penjualan)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatRupiah(r.nontunai)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatRupiah(r.pengeluaran_laci)}</td>
              <td className="py-2 text-right tabular-nums">{formatRupiah(r.jne_tunai)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ShiftActivityCard({ shiftId }: { shiftId: number }) {
  const q = useQuery({
    queryKey: ["shift", shiftId, "aktivitas"],
    queryFn: () => getShiftActivityApi(shiftId),
  });
  return (
    <div className="rounded-xl border border-[#E4EAE6] bg-white p-4">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
        <Users className="size-4 text-[#1B4332]" aria-hidden="true" />
        Aktivitas per Karyawan
      </p>
      {q.isLoading ? <p className="text-sm text-[#64748B]">Memuat…</p> : <ActivityTable rows={q.data ?? []} />}
    </div>
  );
}
