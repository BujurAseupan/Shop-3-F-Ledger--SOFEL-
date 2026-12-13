import { useState } from "react";
import { CupSoda } from "lucide-react";

/** Nama menu → slug file foto, mis. "Matcha OG" → "matcha-og". */
export function menuSlug(nama: string): string {
  return nama
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Foto menu dari /menu/<slug>.webp bila tersedia di laptop (tidak disimpan di repo),
 * selain itu ikon cup sebagai placeholder. */
export function MenuPhoto({ nama, size = 40 }: { nama: string; size?: number }) {
  const [gagal, setGagal] = useState(false);
  if (gagal) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#E8F5EE] text-[#1B4332]"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <CupSoda style={{ width: size * 0.5, height: size * 0.5 }} />
      </span>
    );
  }
  return (
    <img
      src={`/menu/${menuSlug(nama)}.webp`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setGagal(true)}
      className="shrink-0 rounded-lg bg-[#F8FAF9] object-contain"
      style={{ width: size, height: size }}
    />
  );
}
