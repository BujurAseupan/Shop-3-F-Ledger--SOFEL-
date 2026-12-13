import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "flex min-h-22 w-full rounded-lg border border-[#D4DFD8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] shadow-2xs transition-colors placeholder:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332] focus-visible:border-[#1B4332] disabled:cursor-not-allowed disabled:bg-[#F8FAF9] disabled:opacity-60",
        className
      )}
      {...props}
    />
  );
}
