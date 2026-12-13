"""Parser berbasis aturan untuk pesan bot. Dipakai untuk perintah (/jual, /belanja, ...)
dan sebagai cadangan bila Gemini tidak tersedia."""

import re
from dataclasses import dataclass
from difflib import SequenceMatcher

ALIASES = [
    (r"\bes\s*teh\b", "sie teh"),
    (r"\bsi\s*teh\b", "sie teh"),
    (r"\bsiteh\b", "sie teh"),
    (r"\bgede\b|\bbesar\b|\blarge\b", "l"),
    (r"\bkecil\b|\breguler\b|\bregular\b", "r"),
    (r"\bkopi\b", "coffee"),
]

KATEGORI_KATA = [
    ("es_batu", ("es batu", "esbatu", "es balok", "batu es")),
    ("galon", ("galon", "air mineral", "aqua")),
    ("operasional", ("wifi", "listrik", "token", "pulsa", "sabun", "plastik", "kresek", "sedotan", "tisu")),
    ("bahan_baku", ("susu", "gula", "bubuk", "matcha", "kopi", "teh", "sirup", "selai", "cup", "bahan")),
]

NONTUNAI_KATA = {"qris": "qris", "gofood": "gofood", "go food": "gofood", "gojek": "gofood",
                 "grabfood": "grabfood", "grab food": "grabfood", "grab": "grabfood"}


def normalize(text: str) -> str:
    t = text.lower()
    t = re.sub(r"[()\[\]/\-_.]", " ", t)
    for pat, rep in ALIASES:
        t = re.sub(pat, rep, t)
    return re.sub(r"\s+", " ", t).strip()


_MONEY = re.compile(r"(?<![\w])(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)?(?![a-z])", re.I)


def parse_money(text: str) -> int | None:
    """'15rb' → 15000, '15.000' → 15000, '1,5jt' → 1500000, '15' → 15000 (angka < 1000 dianggap ribu)."""
    m = _MONEY.search(text.lower().replace("rp", " "))
    if not m:
        return None
    num, suf = m.group(1), (m.group(2) or "").lower()
    if re.fullmatch(r"\d{1,3}(?:[.,]\d{3})+", num):
        val = float(num.replace(".", "").replace(",", ""))
    else:
        val = float(num.replace(",", "."))
    if suf in ("rb", "ribu", "k"):
        val *= 1_000
    elif suf in ("jt", "juta"):
        val *= 1_000_000
    elif val < 1000:
        val *= 1_000
    return int(round(val))


def parse_money_list(text: str) -> list[int]:
    out = []
    for m in _MONEY.finditer(text.lower().replace("rp", " ")):
        v = parse_money(m.group(0))
        if v is not None:
            out.append(v)
    return out


@dataclass
class MenuMatch:
    id: int
    nama: str
    score: float


class MenuMatcher:
    def __init__(self, items: list[tuple[int, str]]):
        self.items = [(i, n, normalize(n)) for i, n in items]

    def match(self, text: str) -> MenuMatch | None:
        q = normalize(text)
        if not q:
            return None
        best: MenuMatch | None = None
        q_tokens = set(q.split())
        for i, nama, norm in self.items:
            if q == norm:
                return MenuMatch(i, nama, 1.0)
            score = SequenceMatcher(None, q, norm).ratio()
            n_tokens = set(norm.split())
            if q_tokens and q_tokens <= n_tokens:
                # semua kata yang diketik ada di nama menu; makin sedikit kata tambahan makin yakin
                score = max(score, 0.75 + 0.25 * len(q_tokens) / len(n_tokens))
            if best is None or score > best.score:
                best = MenuMatch(i, nama, score)
        # tanpa kecocokan kata utuh, wajib sangat mirip (typo ringan) agar 'matcha oreo' tidak jadi 'Matcha OG'
        return best if best and best.score >= 0.85 else None


_QTY = re.compile(r"(?:(?<=\s)|^)(?:x\s*)?(\d{1,4})\s*(?:x|pcs|cup|gelas)?(?=\s|$)", re.I)


def split_chunks(text: str) -> list[str]:
    parts = re.split(r"[,;\n]+|\s+(?:dan|sama|terus|trus|lalu|\+|&)\s+", text, flags=re.I)
    return [p.strip() for p in parts if p and p.strip()]


def parse_sale_chunk(chunk: str) -> tuple[str, int]:
    """'matcha og 5' / '5 matcha og' / 'matcha og x5' → ('matcha og', 5). Tanpa angka → qty 1."""
    m = _QTY.search(chunk)
    if not m:
        return chunk.strip(), 1
    name = (chunk[:m.start()] + " " + chunk[m.end():]).strip()
    return name, int(m.group(1))


_METODE_KATA = [(r"\bgo\s*food\b|\bgojek\b", "gofood"), (r"\bgrab\s*food\b|\bgrab\b", "grabfood"),
                (r"\bqris\b", "qris"), (r"\b(tunai|cash|kes)\b", "tunai")]


def extract_metode(text: str) -> tuple[str | None, str]:
    """'matcha og 2 qris' → ('qris', 'matcha og 2'). Juga membuang kata 'bayar/pakai/via'."""
    metode = None
    t = text
    for pat, val in _METODE_KATA:
        if re.search(pat, t, re.I):
            metode = metode or val
            t = re.sub(pat, " ", t, flags=re.I)
    if metode:
        t = re.sub(r"\b(bayar(nya)?|pakai|pake|via|lewat|dibayar)\b", " ", t, flags=re.I)
    return metode, re.sub(r"\s+", " ", t).strip()


def parse_sales(text: str, matcher: MenuMatcher) -> tuple[list[dict], list[str]]:
    """Kembalikan (items, tidak_dikenal). items = [{menu_item_id, nama, qty, metode}].

    Cara bayar bisa per potongan ('matcha og 2 qris') atau untuk semua ('..., bayar gofood').
    Default tunai."""
    rows: list[tuple[str, str | None]] = []
    semua: str | None = None
    for chunk in split_chunks(text):
        metode, sisa = extract_metode(chunk)
        if metode and not re.search(r"[a-z]{3,}", sisa.lower()):
            semua = metode  # potongan isinya cuma cara bayar
            continue
        rows.append((chunk if not metode else sisa, metode))
    items: dict[tuple[int, str], dict] = {}
    unknown: list[str] = []
    for chunk, metode in rows:
        name, qty = parse_sale_chunk(chunk)
        name = re.sub(r"^(laku|terjual|jual|tadi|ada)\s+", "", name, flags=re.I)
        mm = matcher.match(name)
        if mm is None or qty <= 0:
            unknown.append(chunk)
            continue
        m = metode or semua or "tunai"
        it = items.setdefault((mm.id, m), {"menu_item_id": mm.id, "nama": mm.nama, "qty": 0, "metode": m})
        it["qty"] += qty
    return list(items.values()), unknown


def guess_kategori(text: str) -> str:
    t = text.lower()
    for kat, words in KATEGORI_KATA:
        if any(w in t for w in words):
            return kat
    return "bahan_baku"


def parse_expense(text: str) -> dict | None:
    nominal = parse_money(text)
    if not nominal:
        return None
    ket = re.sub(_MONEY, " ", text.lower().replace("rp", " "))
    ket = re.sub(r"\b(beli|belanja|bayar)\b", " ", ket)
    ket = re.sub(r"\s+", " ", ket).strip(" ,.-") or None
    return {"kategori": guess_kategori(text), "nominal": nominal, "keterangan": ket}


def parse_noncash(text: str) -> dict | None:
    t = text.lower()
    metode = next((v for k, v in NONTUNAI_KATA.items() if k in t), None)
    nominal = parse_money(re.sub(r"go\s*food|grab\s*food", " ", t))
    if not metode or not nominal:
        return None
    return {"metode": metode, "nominal": nominal}


_SETOR = re.compile(r"setor\w*\s*(?:ke\s+\w+\s*)?(?:rp\.?\s*)?(\d[\d.,]*\s*(?:rb|ribu|k|jt|juta)?)", re.I)
_SISA = re.compile(r"(?:sisa|laci|fisik|tinggal)\w*\s*(?:di\s+laci\s*)?(?:rp\.?\s*)?(\d[\d.,]*\s*(?:rb|ribu|k|jt|juta)?)", re.I)


def parse_intents(text: str, matcher: MenuMatcher) -> dict:
    """Niat non-transaksi dari kalimat bebas: buka/tutup laci, void, info."""
    low = text.lower()
    out: dict = {}
    if re.search(r"\b(void|batal(in|kan)?|hapus|salah (input|ketik|catat))\b", low):
        jenis = ("nontunai" if any(k in low for k in NONTUNAI_KATA) else
                 "jne" if "jne" in low else
                 "belanja" if re.search(r"\b(belanja|beli|es batu|galon)\b", low) else "jual")
        m = matcher.match(re.sub(r"\b(void|batal\w*|hapus|salah|input|ketik|catat|yang|tadi|penjualan|jual)\b", " ", low))
        out["void"] = [{"jenis": jenis, "menu": m.nama if (m and jenis == "jual") else None,
                        "alasan": "dibatalkan lewat chat"}]
        return out
    if re.search(r"\btutup\b", low):
        s, st = _SISA.search(low), _SETOR.search(low)
        out["tutup"] = {"uang_sisa_laci": parse_money(s.group(1)) if s else None,
                        "setoran": parse_money(st.group(1)) if st else None}
        return out
    if re.search(r"\bbuka\b", low):
        out["buka"] = {"modal": parse_money(low) or 0, "lokasi": "cfd" if "cfd" in low else "toko"}
        return out
    if not re.search(r"\d", low):
        if re.search(r"\b(ringkas|ringkasan|rekap)\b", low):
            out["info"] = "ringkas"
        elif re.search(r"\bstok\b", low):
            out["info"] = "stok"
        elif re.search(r"\blaporan\b", low):
            out["info"] = "laporan"
        elif re.search(r"\b(bantuan|help|cara)\b", low):
            out["info"] = "bantuan"
    return out


def parse_free_text(text: str, matcher: MenuMatcher) -> dict:
    """Cadangan tanpa LLM: niat buka/tutup/void/info dulu, lalu tiap potongan kalimat ditebak jenisnya."""
    out = {"jual": [], "belanja": [], "nontunai": [], "jne": [], "tidak_dipahami": []}
    niat = parse_intents(text, matcher)
    if niat:
        out.update(niat)
        return out
    sales_chunks = []
    for chunk in split_chunks(text):
        low = chunk.lower()
        if "jne" in low or "paket" in low or "resi" in low:
            n = parse_money(low)
            if n:
                out["jne"].append({"metode": "qris" if "qris" in low else "cash", "nominal": n})
                continue
        if any(k in low for k in NONTUNAI_KATA):
            _, tanpa_metode = extract_metode(low)
            nama, _ = parse_sale_chunk(tanpa_metode)
            nama = re.sub(r"^(laku|terjual|jual|tadi|ada)\s+", "", nama, flags=re.I)
            nc = None if matcher.match(nama) else parse_noncash(low)  # 'matcha og 2 qris' = penjualan
            if nc:
                out["nontunai"].append(nc)
                continue
        if re.search(r"\b(beli|belanja|bayar)\b", low) or re.search(r"\d\s*(rb|ribu|k|jt)\b", low):
            ex = parse_expense(low)
            if ex:
                out["belanja"].append(ex)
                continue
        sales_chunks.append(chunk)
    if sales_chunks:
        items, unknown = parse_sales(", ".join(sales_chunks), matcher)
        out["jual"] = items
        out["tidak_dipahami"] = unknown
    return out
