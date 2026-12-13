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
            "menu": {"type": "STRING"}, "qty": {"type": "INTEGER"}}, "required": ["menu", "qty"]}},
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
        "tidak_dipahami": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["jual", "belanja", "nontunai", "jne", "tidak_dipahami"],
}

PROMPT = """Kamu membantu kasir toko minuman "3 Fresh" (juga agen JNE) mencatat transaksi.
Ubah pesan karyawan menjadi JSON sesuai skema. Aturan:
- "jual": menu yang terjual. Field "menu" WAJIB persis salah satu nama dari DAFTAR MENU. "es teh"/"sie teh" kecil = Sie Teh R, besar = Sie Teh L.
- "belanja": pengeluaran yang dibayar dari laci (es batu, galon, bahan, dll). Nominal dalam rupiah penuh ("15rb" = 15000).
- "nontunai": uang penjualan yang masuk lewat QRIS/GoFood/GrabFood.
- "jne": uang ekspedisi/paket JNE yang diterima ("cash" bila tunai).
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
