import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const voidSchema = z.object({
  alasan: z
    .string()
    .trim()
    .min(3, "Alasan void minimal 3 karakter")
    .max(500, "Alasan maksimal 500 karakter"),
});

type VoidFormValues = z.infer<typeof voidSchema>;

interface VoidModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  itemSummary?: string;
  isPending?: boolean;
  onConfirm: (alasan: string) => Promise<void> | void;
}

export function VoidModal({
  open,
  onOpenChange,
  title = "Void Transaksi",
  itemSummary,
  isPending = false,
  onConfirm,
}: VoidModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<VoidFormValues>({
    resolver: zodResolver(voidSchema),
    defaultValues: { alasan: "" },
  });

  useEffect(() => {
    if (!open) {
      reset({ alasan: "" });
    }
  }, [open, reset]);

  const onSubmit = async (values: VoidFormValues) => {
    await onConfirm(values.alasan);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#DC2626]">
            <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
            {title}
          </DialogTitle>
          <DialogDescription>
            Transaksi bersifat permanen dan tidak dihapus. Status akan berubah menjadi{" "}
            <span className="font-semibold text-[#DC2626]">Void</span> dan tercatat di audit log.
          </DialogDescription>
        </DialogHeader>

        {itemSummary ? (
          <div className="rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-sm text-red-950">
            {itemSummary}
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="void-alasan">Alasan Void (wajib, minimal 3 karakter)</Label>
            <Textarea
              id="void-alasan"
              placeholder="Contoh: Salah input jumlah cup…"
              disabled={isPending}
              {...register("alasan")}
            />
            {errors.alasan ? (
              <p className="text-xs font-medium text-[#DC2626]" role="alert">
                {errors.alasan.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Memproses…
                </>
              ) : (
                "Konfirmasi Void"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
