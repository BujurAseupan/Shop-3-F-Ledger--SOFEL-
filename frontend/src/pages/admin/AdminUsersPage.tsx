import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { Edit2, Loader2, Send, Trash2, UserPlus, Users } from "lucide-react";
import { createUserApi, deleteUserApi, listUsersApi, updateUserApi } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate } from "@/lib/format";
import { ROLE_LABELS, type UserOut } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { EmptyState } from "@/components/shared/EmptyState";

const createUserSchema = z.object({
  nama: z.string().trim().min(1, "Nama wajib diisi").max(100, "Maksimal 100 karakter"),
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter")
    .max(50, "Maksimal 50 karakter")
    .regex(/^[a-zA-Z0-9_.]+$/, "Hanya huruf, angka, titik (.), dan underscore (_)"),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter")
    .max(128, "Maksimal 128 karakter"),
  role: z.enum(["admin", "karyawan"]),
  telegram_chat_id: z.string().trim().optional(),
});

const editUserSchema = z.object({
  nama: z.string().trim().min(1, "Nama wajib diisi").max(100, "Maksimal 100 karakter"),
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter")
    .max(50, "Maksimal 50 karakter")
    .regex(/^[a-zA-Z0-9_.]+$/, "Hanya huruf, angka, titik (.), dan underscore (_)"),
  role: z.enum(["admin", "karyawan"]),
  password: z
    .string()
    .refine((v) => v === "" || (v.length >= 8 && v.length <= 128), {
      message: "Kosongkan jika tidak reset password, atau minimal 8 karakter",
    }),
  aktif: z.boolean(),
  telegram_chat_id: z.string().trim(),
});

type CreateUserValues = z.infer<typeof createUserSchema>;
type EditUserValues = z.infer<typeof editUserSchema>;

export function AdminUsersPage() {
  const { user: currentUser, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserOut | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserOut | null>(null);

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: listUsersApi,
  });

  const createForm = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      nama: "",
      username: "",
      password: "",
      role: "karyawan",
      telegram_chat_id: "",
    },
  });

  const editForm = useForm<EditUserValues>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      nama: "",
      username: "",
      role: "karyawan",
      password: "",
      aktif: true,
      telegram_chat_id: "",
    },
  });

  useEffect(() => {
    if (editingUser) {
      editForm.reset({
        nama: editingUser.nama,
        username: editingUser.username,
        role: editingUser.role,
        password: "",
        aktif: editingUser.aktif,
        telegram_chat_id: editingUser.telegram_chat_id ?? "",
      });
    }
  }, [editingUser, editForm]);

  const createMutation = useMutation({
    mutationFn: (v: CreateUserValues) =>
      createUserApi({
        nama: v.nama,
        username: v.username,
        password: v.password,
        role: v.role,
        telegram_chat_id: v.telegram_chat_id || null,
      }),
    onSuccess: (created) => {
      toast.success(`Akun "${created.nama}" (@${created.username}) berhasil dibuat`);
      createForm.reset();
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values, isSelf }: { id: number; values: EditUserValues; isSelf: boolean }) =>
      updateUserApi(id, {
        nama: values.nama,
        username: values.username,
        ...(isSelf ? {} : { role: values.role, aktif: values.aktif }),
        ...(values.password ? { password: values.password } : {}),
        telegram_chat_id: values.telegram_chat_id,
      }),
    onSuccess: (updated) => {
      toast.success(`Akun "${updated.nama}" (@${updated.username}) berhasil diperbarui`);
      setEditingUser(null);
      if (currentUser && updated.id === currentUser.id) void refreshUser();
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, aktif }: { id: number; aktif: boolean }) =>
      updateUserApi(id, { aktif }),
    onSuccess: (updated) => {
      toast.success(
        `Akun "${updated.nama}" ${updated.aktif ? "diaktifkan" : "dinonaktifkan"}`
      );
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteUserApi(id),
    onSuccess: (res) => {
      toast.success(res.pesan);
      setDeletingUser(null);
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const users = usersQuery.data ?? [];
  const isEditingSelf = Boolean(editingUser && currentUser && editingUser.id === currentUser.id);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengguna"
        description="Kelola akun karyawan dan admin, reset password, serta tautkan Telegram Chat ID untuk bot."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="size-4" aria-hidden="true" />
            Tambah Pengguna
          </Button>
        }
      />

      <Card>
        <CardContent className="pt-5">
          {usersQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : users.length === 0 ? (
            <EmptyState
              icon={<Users className="size-5" aria-hidden="true" />}
              title="Belum ada pengguna"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama & Username</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Telegram Chat ID</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0F172A]">{u.nama}</span>
                          {isSelf ? (
                            <Badge variant="default" className="text-[10px]">
                              Anda
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-[#64748B]" translate="no">
                          @{u.username}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.role === "admin" ? "default" : "secondary"}>
                          {ROLE_LABELS[u.role]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono text-[#475569]">
                        {u.telegram_chat_id ? (
                          <span className="inline-flex items-center gap-1">
                            <Send className="size-3 text-[#1B4332]" aria-hidden="true" />
                            {u.telegram_chat_id}
                          </span>
                        ) : (
                          <span className="text-[#94A3B8]">Belum ditautkan</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={u.aktif}
                            disabled={isSelf || toggleActiveMutation.isPending}
                            aria-label={`Aktifkan/nonaktifkan ${u.nama}`}
                            onCheckedChange={(checked) =>
                              toggleActiveMutation.mutate({ id: u.id, aktif: checked })
                            }
                          />
                          <span className="text-xs text-[#475569]">
                            {u.aktif ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-[#64748B] whitespace-nowrap">
                        {formatDate(u.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingUser(u)}
                          >
                            <Edit2 className="size-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                          {isSelf ? null : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-[#DC2626] hover:text-[#B91C1C]"
                              aria-label={`Hapus ${u.nama}`}
                              onClick={() => setDeletingUser(u)}
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                              Hapus
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Delete User Dialog */}
      <Dialog
        open={Boolean(deletingUser)}
        onOpenChange={(open) => !open && !deleteMutation.isPending && setDeletingUser(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Pengguna @{deletingUser?.username}?</DialogTitle>
            <DialogDescription>
              Akun {deletingUser?.nama} akan hilang dari daftar dan tidak bisa login ke web maupun
              bot Telegram, dan usernamenya bisa dipakai lagi. Riwayat shift, transaksi, dan audit
              log yang pernah dibuat akun ini tetap disimpan. Akun yang belum pernah dipakai dihapus
              permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingUser(null)}
              disabled={deleteMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deletingUser && deleteMutation.mutate(deletingUser.id)}
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Menghapus…
                </>
              ) : (
                "Hapus Akun"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buat Pengguna Baru</DialogTitle>
            <DialogDescription>
              Username hanya boleh huruf, angka, titik, dan underscore. Password minimal 8 karakter.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={createForm.handleSubmit((v) => createMutation.mutate(v))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="cu-nama">Nama Lengkap</Label>
              <Input
                id="cu-nama"
                placeholder="Contoh: Rina Sari…"
                disabled={createMutation.isPending}
                {...createForm.register("nama")}
              />
              {createForm.formState.errors.nama ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {createForm.formState.errors.nama.message}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cu-username">Username</Label>
                <Input
                  id="cu-username"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Contoh: rina_kasir…"
                  disabled={createMutation.isPending}
                  {...createForm.register("username")}
                />
                {createForm.formState.errors.username ? (
                  <p className="text-xs font-medium text-[#DC2626]" role="alert">
                    {createForm.formState.errors.username.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cu-role">Role</Label>
                <Controller
                  control={createForm.control}
                  name="role"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={createMutation.isPending}
                    >
                      <SelectTrigger id="cu-role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="karyawan">Karyawan</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cu-password">Password Awal</Label>
              <Input
                id="cu-password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimal 8 karakter…"
                disabled={createMutation.isPending}
                {...createForm.register("password")}
              />
              {createForm.formState.errors.password ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {createForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cu-tg">Telegram Chat ID (opsional)</Label>
              <Input
                id="cu-tg"
                autoComplete="off"
                spellCheck={false}
                placeholder="Contoh: 123456789…"
                disabled={createMutation.isPending}
                {...createForm.register("telegram_chat_id")}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={createMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Membuat…
                  </>
                ) : (
                  "Buat Akun"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => !open && setEditingUser(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Pengguna @{editingUser?.username}</DialogTitle>
            <DialogDescription>
              {isEditingSelf
                ? "Kontrol perubahan role dan status nonaktif dinonaktifkan untuk akun Anda sendiri."
                : "Ubah data pengguna, reset password, atau perbarui Telegram Chat ID."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={editForm.handleSubmit((values) => {
              if (!editingUser) return;
              updateMutation.mutate({
                id: editingUser.id,
                values,
                isSelf: isEditingSelf,
              });
            })}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="eu-nama">Nama Lengkap</Label>
              <Input
                id="eu-nama"
                disabled={updateMutation.isPending}
                {...editForm.register("nama")}
              />
              {editForm.formState.errors.nama ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {editForm.formState.errors.nama.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eu-username">Username (untuk login)</Label>
              <Input
                id="eu-username"
                autoComplete="off"
                spellCheck={false}
                disabled={updateMutation.isPending}
                {...editForm.register("username")}
              />
              {editForm.formState.errors.username ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {editForm.formState.errors.username.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eu-role">Role</Label>
              <Controller
                control={editForm.control}
                name="role"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isEditingSelf || updateMutation.isPending}
                  >
                    <SelectTrigger id="eu-role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="karyawan">Karyawan</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
              {isEditingSelf ? (
                <p className="text-xs text-[#64748B]">
                  Tidak dapat menurunkan role akun yang sedang login.
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eu-password">Reset Password (opsional)</Label>
              <Input
                id="eu-password"
                type="password"
                autoComplete="new-password"
                placeholder="Biarkan kosong jika tidak diubah…"
                disabled={updateMutation.isPending}
                {...editForm.register("password")}
              />
              {editForm.formState.errors.password ? (
                <p className="text-xs font-medium text-[#DC2626]" role="alert">
                  {editForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eu-tg">Telegram Chat ID</Label>
              <Input
                id="eu-tg"
                autoComplete="off"
                spellCheck={false}
                placeholder="Kosongkan untuk melepas tautan…"
                disabled={updateMutation.isPending}
                {...editForm.register("telegram_chat_id")}
              />
            </div>

            <div className="flex items-center gap-2.5 rounded-lg border border-[#E4EAE6] bg-[#F8FAF9] px-3.5 py-2.5">
              <Controller
                control={editForm.control}
                name="aktif"
                render={({ field }) => (
                  <Switch
                    id="eu-aktif"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isEditingSelf || updateMutation.isPending}
                  />
                )}
              />
              <Label htmlFor="eu-aktif" className="text-xs text-[#334155] cursor-pointer">
                Akun aktif (dapat login ke web & bot Telegram)
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
                disabled={updateMutation.isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan…
                  </>
                ) : (
                  "Simpan Perubahan"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
