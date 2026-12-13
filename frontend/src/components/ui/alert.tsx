import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative w-full rounded-xl border px-4 py-3 text-sm flex items-start gap-3",
  {
    variants: {
      variant: {
        default: "border-[#D4DFD8] bg-[#F8FAF9] text-[#0F172A]",
        positive: "border-emerald-200 bg-emerald-50/90 text-emerald-950 [&>svg]:text-[#15803D]",
        warning: "border-amber-200 bg-amber-50/90 text-amber-950 [&>svg]:text-[#D97706]",
        destructive: "border-red-200 bg-red-50/90 text-red-950 [&>svg]:text-[#DC2626]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export function Alert({
  className,
  variant,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
  );
}

export function AlertTitle({ className, ...props }: ComponentProps<"h5">) {
  return (
    <h5 className={cn("font-semibold leading-snug tracking-tight", className)} {...props} />
  );
}

export function AlertDescription({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("text-sm opacity-90 leading-relaxed", className)} {...props} />
  );
}
