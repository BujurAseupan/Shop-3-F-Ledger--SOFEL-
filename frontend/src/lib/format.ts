const intFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
});

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Format angka bulat rupiah: Rp15.000, -Rp5.000, "-" untuk null/undefined.
 */
export function formatRupiah(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) {
    return "-";
  }
  const intVal = Math.trunc(n);
  if (intVal < 0) {
    return `-Rp${intFormatter.format(Math.abs(intVal))}`;
  }
  return `Rp${intFormatter.format(intVal)}`;
}

export function formatRupiahSigned(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) {
    return "-";
  }
  const intVal = Math.trunc(n);
  if (intVal > 0) {
    return `+Rp${intFormatter.format(intVal)}`;
  }
  return formatRupiah(intVal);
}

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) {
    return "-";
  }
  return intFormatter.format(Math.trunc(n));
}

export function formatCompactRupiah(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1)}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}Rp${abs}`;
}

function parseDateValue(value: string | Date): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (!value) return null;
  // ISO date-only YYYY-MM-DD -> parse as local date to avoid UTC off-by-one
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const d = parseDateValue(value);
  return d ? dateFormatter.format(d) : String(value);
}

export function formatShortDate(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const d = parseDateValue(value);
  return d ? shortDateFormatter.format(d) : String(value);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const d = parseDateValue(value);
  return d ? dateTimeFormatter.format(d) : String(value);
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return "-";
  const d = parseDateValue(value);
  return d ? timeFormatter.format(d) : String(value);
}

export function todayISODate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function firstDayOfMonthISODate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}-01`;
}

export function daysAgoISODate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function daysBetween(startISO: string, endISO: string): number {
  const a = parseDateValue(startISO);
  const b = parseDateValue(endISO);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatThousandsInput(n: number | undefined | null): string {
  if (n === undefined || n === null || Number.isNaN(n)) return "";
  return intFormatter.format(Math.trunc(n));
}
