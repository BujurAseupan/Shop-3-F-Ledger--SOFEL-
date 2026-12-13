"""Gemini hanya menerjemahkan chat bebas menjadi JSON. Tidak pernah menyimpan data;
bot selalu minta konfirmasi. Bila key kosong, kuota habis, atau error, kembalikan None
dan bot memakai parser aturan."""

import json
import logging

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)

URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "jual": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
            "menu": {"type": "STRING"}, "qty": {"type": "INTEGER"},
            "bayar": {"type": "STRING", "enum": ["tunai", "qris", "gofood", "grabfood"]}},
            "required": ["menu", "qty"]}},
        "belanja": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
            "kategori": {"type": "STRING",
                         "enum": ["es_batu", "galon", "bahan_baku", "operasional", "tak_terduga"]},
            "nominal": {"type": "INTEGER"}, "keterangan": {"type": "STRING"}},
            "required": ["kategori", "nominal"]}},
        "nontunai": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
            "metode": {"type": "STRING", "enum": ["qris", "gofood", "grabfood"]},
            "nominal": {"type": "INTEGER"}}, "required": ["metode", "nominal"]}},
        "jne": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
            "metode": {"type": "STRING", "enum": ["cash", "qris"]},
            "nominal": {"type": "INTEGER"}}, "required": ["metode", "nominal"]}},
        "buka": {"type": "OBJECT", "properties": {
            "modal": {"type": "INTEGER"}, "lokasi": {"type": "STRING", "enum": ["toko", "cfd"]}}},
        "tutup": {"type": "OBJECT", "properties": {
            "uang_sisa_laci": {"type": "INTEGER"}, "setoran": {"type": "INTEGER"}}},
        "void": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
            "jenis": {"type": "STRING", "enum": ["jual", "nontunai", "belanja", "jne"]},
            "menu": {"type": "STRING"}, "alasan": {"type": "STRING"}}, "required": ["jenis"]}},
        "info": {"type": "STRING", "enum": ["ringkas", "stok", "laporan", "bantuan", "tidak"]},
        "tidak_dipahami": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["jual", "belanja", "nontunai", "jne", "tidak_dipahami"],
}

PROMPT = """Kamu membantu kasir toko minuman "3 Fresh" (juga agen JNE) mencatat transaksi.
Ubah pesan karyawan menjadi JSON sesuai skema. Aturan:
- "jual": menu yang terjual. Field "menu" WAJIB persis salah satu nama dari DAFTAR MENU. "es teh"/"sie teh" kecil = Sie Teh R, besar = Sie Teh L. Field "bayar" = cara bayar penjualan itu (qris/gofood/grabfood bila disebut untuk menu itu atau untuk semua, selain itu "tunai").
- "belanja": pengeluaran yang dibayar dari laci (es batu, galon, bahan, dll). Nominal dalam rupiah penuh ("15rb" = 15000).
- "nontunai": HANYA untuk nominal uang nontunai yang disebut terpisah tanpa menu (mis. "qris masuk 30rb"). Penjualan menu yang dibayar QRIS cukup diberi "bayar" di "jual", jangan diulang di sini.
- "jne": uang ekspedisi/paket JNE yang diterima ("cash" bila tunai).
- "buka": isi HANYA bila karyawan ingin membuka laci/shift hari ini; "modal" = uang awal di laci (0 bila tidak disebut).
- "tutup": isi HANYA bila karyawan ingin menutup laci/shift. "uang_sisa_laci" = uang fisik yang tertinggal di laci SETELAH setoran diambil; "setoran" = uang yang diserahkan ke pemilik. Bila salah satu tidak disebut jelas, kosongkan field itu (jangan menebak).
- "void": isi bila karyawan ingin membatalkan/menghapus input yang salah. "menu" = nama menu dari DAFTAR MENU bila jenis jual; "alasan" = alasan singkat.
- "info": "ringkas" bila minta ringkasan/rekap laci, "stok" bila tanya stok cup, "laporan" bila minta laporan, "bantuan" bila tanya cara pakai; selain itu "tidak".
- Bagian yang tidak bisa dipetakan masukkan ke "tidak_dipahami". Jangan mengarang angka.

DAFTAR MENU:
{menu}

PESAN:
{text}"""


def parse_with_gemini(text: str, menu_names: list[str], client: httpx.Client | None = None) -> dict | None:
    s = get_settings()
    if not s.gemini_api_key:
        return None
    body = {
        "contents": [{"parts": [{"text": PROMPT.format(menu="\n".join(menu_names), text=text)}]}],
        "generationConfig": {"temperature": 0, "responseMimeType": "application/json",
                             "responseSchema": SCHEMA},
    }
    c = client or httpx.Client(timeout=15)
    models = [m for m in (s.gemini_model, s.gemini_fallback_model) if m]
    try:
        for i, model in enumerate(models):
            r = c.post(URL.format(model=model), json=body, headers={"x-goog-api-key": s.gemini_api_key})
            if r.status_code in (429, 500, 503) and i < len(models) - 1:
                log.info("Gemini %s sibuk (%s), coba model cadangan", model, r.status_code)
                continue  # model utama sedang ramai; coba model cadangan
            r.raise_for_status()
            parts = r.json()["candidates"][0]["content"]["parts"]
            raw = [p["text"] for p in parts if "text" in p and not p.get("thought")][-1]
            data = json.loads(raw)
            return data if isinstance(data, dict) else None
        return None
    except Exception as e:  # kuota habis, jaringan, format aneh → pakai parser aturan
        log.warning("Gemini gagal, pakai parser aturan: %s", type(e).__name__)
        return None
