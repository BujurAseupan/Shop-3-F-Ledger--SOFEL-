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


def parse_sales(text: str, matcher: MenuMatcher) -> tuple[list[dict], list[str]]:
    """Kembalikan (items, tidak_dikenal). items = [{menu_item_id, nama, qty}]"""
    items: dict[int, dict] = {}
    unknown: list[str] = []
    for chunk in split_chunks(text):
        name, qty = parse_sale_chunk(chunk)
        name = re.sub(r"^(laku|terjual|jual|tadi|ada)\s+", "", name, flags=re.I)
        mm = matcher.match(name)
        if mm is None or qty <= 0:
            unknown.append(chunk)
            continue
        it = items.setdefault(mm.id, {"menu_item_id": mm.id, "nama": mm.nama, "qty": 0})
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


def parse_free_text(text: str, matcher: MenuMatcher) -> dict:
    """Cadangan tanpa LLM: tiap potongan kalimat ditebak jenisnya."""
    out = {"jual": [], "belanja": [], "nontunai": [], "jne": [], "tidak_dipahami": []}
    sales_chunks = []
    for chunk in split_chunks(text):
        low = chunk.lower()
        if "jne" in low or "paket" in low or "resi" in low:
            n = parse_money(low)
            if n:
                out["jne"].append({"metode": "qris" if "qris" in low else "cash", "nominal": n})
                continue
        if any(k in low for k in NONTUNAI_KATA):
            nc = parse_noncash(low)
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
