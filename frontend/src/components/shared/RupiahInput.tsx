import type { ChangeEvent, ComponentProps } from "react";
import { formatThousandsInput } from "@/lib/format";
import { cn } from "@/lib/utils";

interface RupiahInputProps
  extends Omit<ComponentProps<"input">, "value" | "onChange" | "type"> {
  value: number | undefined;
  onValueChange: (value: number | undefined) => void;
  allowZero?: boolean;
}

/**
 * Input nominal rupiah bilangan bulat (integer only, tanpa float).
 * Menampilkan pemisah ribuan agar kasir/admin minim salah ketik.
 */
export function RupiahInput({
  value,
  onValueChange,
  allowZero = true,
  className,
  placeholder = "0",
  ...props
}: RupiahInputProps) {
  const displayValue =
    value === undefined || Number.isNaN(value)
      ? ""
      : value === 0 && !allowZero
        ? ""
        : formatThousandsInput(value);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D+/g, "");
    if (!digitsOnly) {
      onValueChange(undefined);
      return;
    }
    const parsed = Number.parseInt(digitsOnly, 10);
    if (Number.isSafeInteger(parsed)) {
      onValueChange(parsed);
    }
  };

  return (
    <div className="relative flex items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 text-sm font-semibold text-[#64748B]"
      >
        Rp
      </span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        value={displayValue}
        onChange={handleChange}
        placeholder={placeholder}
        className={cn(
          "flex h-11 w-full rounded-lg border border-[#D4DFD8] bg-white pl-10 pr-3.5 py-2 text-sm font-medium text-[#0F172A] tabular-nums shadow-2xs transition-colors placeholder:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332] focus-visible:border-[#1B4332] disabled:cursor-not-allowed disabled:bg-[#F8FAF9] disabled:opacity-60",
          className
        )}
        {...props}
      />
    </div>
  );
}
