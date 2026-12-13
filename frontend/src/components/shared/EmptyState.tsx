import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4DFD8] bg-[#F8FAF9]/60 px-6 py-10 text-center",
        className
      )}
    >
      <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-[#E8F5EE] text-[#1B4332]">
        {icon}
      </div>
      <p className="text-sm font-semibold text-[#0F172A]">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs text-[#64748B] leading-relaxed">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
