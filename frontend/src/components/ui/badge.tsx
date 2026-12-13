import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#E8F5EE] text-[#1B4332]",
        secondary: "border-transparent bg-[#F1F5F3] text-[#475569]",
        positive: "border-emerald-200 bg-emerald-50 text-[#15803D]",
        destructive: "border-red-200 bg-red-50 text-[#DC2626]",
        warning: "border-amber-200 bg-amber-50 text-[#D97706]",
        outline: "border-[#D4DFD8] bg-white text-[#334155]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
