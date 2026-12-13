import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { listAuditLogsApi, verifyAuditLogsApi } from "@/lib/api";
import { useUsersMap } from "@/hooks/useLookupMaps";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { AuditOut, AuditVerify } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

const AUDIT_TABLES = [
  "users",
  "settings",
  "menu_categories",
  "menu_items",
  "cup_types",
  "cup_stock_movements",
  "shifts",
  "sales",
  "noncash_payments",
  "expenses",
  "expedition_deposits",
  "jne_remittances",
];

const PAGE_SIZE = 50;

function formatJsonBlock(raw: string | null): string {
  if (!raw) return "— (kosong)";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function AdminAuditPage() {
  const [tabelFilter, setTabelFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [diffTarget, setDiffTarget] = useState<AuditOut | null>(null);
  const [verifyResult, setVerifyResult] = useState<AuditVerify | null>(null);

  const { data: users = [], map: usersMap } = useUsersMap(true);

  const logsQuery = useQuery({
    queryKey: ["audit-logs", { tabelFilter, userFilter, page }],
    queryFn: () =>
      listAuditLogsApi({
        tabel: tabelFilter === "all" ? undefined : tabelFilter,
        user_id: userFilter === "all" ? undefined : Number(userFilter),
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
  });

  const verifyMutation = useMutation({
    mutationFn: verifyAuditLogsApi,
    onSuccess: (res) => {
      setVerifyResult(res);
    },
  });

  const logs = logsQuery.data ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Log & Integritas Hash"
        description="Jejak permanen seluruh aksi sistem (web & Telegram) dengan rantai hash SHA-256."
        actions={
          <Button
            onClick={() => verifyMutation.mutate()}
            disabled={verifyMutation.isPending}
          >
            {verifyMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Memverifikasi…
              </>
            ) : (
              <>
                <ShieldCheck className="size-4" aria-hidden="true" />
                Verifikasi Rantai Hash
              </>
            )}
          </Button>
        }
      />

      {/* Hash Verification Result Banner */}
      {verifyResult ? (
        <Alert variant={verifyResult.valid ? "positive" : "destructive"}>
          {verifyResult.valid ? (
            <ShieldCheck className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <ShieldAlert className="size-5 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <AlertTitle>
              {verifyResult.valid
                ? "Rantai Hash Valid — Tidak Ada Manipulasi"
                : "Peringatan: Rantai Hash Rusak!"}
            </AlertTitle>
            <AlertDescription className="text-xs space-y-0.5">
              <p>
                Total baris diperiksa:{" "}
                <strong className="tabular-nums">{formatNumber(verifyResult.checked)}</strong>
              </p>
              {!verifyResult.valid ? (
                <>
                  <p>
                    Rusak pada Audit ID:{" "}
                    <strong className="tabular-nums">#{verifyResult.broken_at_id ?? "-"}</strong>
                  </p>
                  <p>
                    Alasan: <strong>{verifyResult.reason ?? "Hash tidak cocok"}</strong>
                  </p>
                </>
              ) : null}
            </AlertDescription>
          </div>
        </Alert>
      ) : null}

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="f-audit-tabel">Tabel</Label>
              <Select
                value={tabelFilter}
                onValueChange={(v) => {
                  setTabelFilter(v);
                  setPage(0);
                }}
              >
                <SelectTrigger id="f-audit-tabel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Tabel</SelectItem>
                  {AUDIT_TABLES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="f-audit-user">Pengguna</Label>
              <Select
                value={userFilter}
                onValueChange={(v) => {
                  setUserFilter(v);
                  setPage(0);
                }}
              >
                <SelectTrigger id="f-audit-user">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Pengguna</SelectItem>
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
                  setTabelFilter("all");
                  setUserFilter("all");
                  setPage(0);
                }}
              >
                Reset Filter
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Audit Table */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          {logsQuery.isLoading ? (
            <Skeleton className="h-52 w-full" />
          ) : logs.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="size-5" aria-hidden="true" />}
              title="Tidak ada catatan audit"
              description="Ubah filter tabel atau pengguna untuk melihat catatan lainnya."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID & Waktu</TableHead>
                  <TableHead>Pengguna</TableHead>
                  <TableHead>Sumber</TableHead>
                  <TableHead>Aksi</TableHead>
                  <TableHead>Tabel & Record</TableHead>
                  <TableHead>Hash</TableHead>
                  <TableHead className="text-right">Diff JSON</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => {
                  const userName = log.user_id
                    ? (usersMap.get(log.user_id)?.nama ?? `User #${log.user_id}`)
                    : "Sistem / Anonim";
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap">
                        <p className="font-semibold tabular-nums">#{log.id}</p>
                        <p className="text-xs text-[#64748B]">{formatDateTime(log.waktu)}</p>
                      </TableCell>
                      <TableCell className="text-sm font-medium">{userName}</TableCell>
                      <TableCell>
                        <Badge variant={log.sumber === "telegram" ? "default" : "outline"}>
                          {log.sumber}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            log.aksi === "void" || log.aksi === "login_gagal"
                              ? "destructive"
                              : log.aksi === "create"
                                ? "positive"
                                : "secondary"
                          }
                        >
                          {log.aksi}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-[#334155]">
                        {log.tabel}
                        {log.record_id ? `#${log.record_id}` : ""}
                      </TableCell>
                      <TableCell
                        className="font-mono text-[11px] text-[#64748B]"
                        title={log.hash}
                      >
                        {log.hash.slice(0, 12)}…
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setDiffTarget(log)}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          Lihat
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          {/* Pagination */}
          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-[#64748B] tabular-nums">
              Halaman {page + 1} · Menampilkan {logs.length} baris
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0 || logsQuery.isFetching}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={logs.length < PAGE_SIZE || logsQuery.isFetching}
                onClick={() => setPage((p) => p + 1)}
              >
                Berikutnya
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* JSON Diff Dialog */}
      <Dialog
        open={Boolean(diffTarget)}
        onOpenChange={(open) => !open && setDiffTarget(null)}
      >
        <DialogContent className="max-w-3xl">
          {diffTarget ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  Detail Audit #{diffTarget.id} · {diffTarget.aksi} ({diffTarget.tabel}
                  {diffTarget.record_id ? `#${diffTarget.record_id}` : ""})
                </DialogTitle>
                <DialogDescription>
                  {formatDateTime(diffTarget.waktu)} · Sumber: {diffTarget.sumber}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    Data Lama
                  </p>
                  <pre className="max-h-72 overflow-auto rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3 text-xs font-mono text-[#334155]">
                    {formatJsonBlock(diffTarget.data_lama)}
                  </pre>
                </div>
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#1B4332]">
                    Data Baru
                  </p>
                  <pre className="max-h-72 overflow-auto rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs font-mono text-[#0F172A]">
                    {formatJsonBlock(diffTarget.data_baru)}
                  </pre>
                </div>
              </div>

              <div className="rounded-xl border border-[#E4EAE6] bg-[#F8FAF9] p-3 text-[11px] font-mono text-[#475569] space-y-1 break-all">
                <p>
                  <strong className="text-[#0F172A]">prev_hash:</strong> {diffTarget.prev_hash}
                </p>
                <p>
                  <strong className="text-[#0F172A]">hash:</strong> {diffTarget.hash}
                </p>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
