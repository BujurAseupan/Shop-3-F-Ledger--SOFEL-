import { useState } from "react";

/** Logo toko dari /brand/logo-3f-fresh.webp bila tersedia di laptop (aset mitra, tidak
 * disimpan di repo), selain itu kotak teks "3F". */
export function BrandLogo({ size = 40, className = "" }: { size?: number; className?: string }) {
  const [gagal, setGagal] = useState(false);
  if (gagal) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-[#1B4332] font-extrabold text-white ${className}`}
        style={{ width: size, height: size, fontSize: size * 0.4 }}
      >
        3F
      </span>
    );
  }
  return (
    <img
      src="/brand/logo-3f-fresh.webp"
      alt="3F Fresh"
      width={size}
      height={size}
      onError={() => setGagal(true)}
      className={`shrink-0 rounded-xl object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
