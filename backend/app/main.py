import logging
import os
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import audit_logs, auth, cups, expenses, jne, menu, reports, sales, shifts, users
from app.routers import settings as settings_router
from app.routers import telegram as telegram_router

settings = get_settings()
log = logging.getLogger("sofel")

# URL request Telegram berisi token bot; jangan sampai tercetak di log server
logging.getLogger("httpx").setLevel(logging.WARNING)



def _auto_webhook() -> None:
    try:
        from app.telegram.set_webhook import register_webhook
        url = settings.public_url.rstrip("/") + "/api/v1/telegram/webhook"
        register_webhook(url)
        log.warning("Webhook Telegram terdaftar ke %s", url)
    except Exception as e:  # jangan gagalkan start server hanya karena Telegram
        log.warning("Gagal mendaftarkan webhook Telegram: %s", e)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.auto_migrate:
        from app import bootstrap
        bootstrap.run()
    if settings.telegram_bot_token and settings.public_url:
        if os.environ.get("VERCEL"):
            # Serverless: thread latar bisa dibekukan, jadi daftarkan langsung
            _auto_webhook()
        else:
            threading.Thread(target=_auto_webhook, daemon=True).start()
    yield


app = FastAPI(
    lifespan=lifespan,
    title="SOFEL API",
    description=(
        "**Shop 3 F Ledger**: pencatatan penjualan, stok cup, kas, dan rekonsiliasi "
        "untuk Toko 3 F (FnB minuman + agen JNE).\n\n"
        "Cara mencoba: panggil `POST /api/v1/auth/login` atau klik tombol **Authorize** "
        "dan isi username/password. Semua nominal dalam **rupiah (bilangan bulat)**.\n\n"
        "Data transaksi tidak pernah diedit atau dihapus; koreksi memakai endpoint `void` "
        "dengan alasan, dan setiap aksi tercatat di audit log berantai hash."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Sistem"], summary="Cek server hidup")
def health():
    return {"status": "ok", "env": settings.env}


API = "/api/v1"
ROUTERS = (
    auth.router, users.router, settings_router.router, menu.router, cups.router,
    shifts.router, sales.router, expenses.router, jne.router, reports.router, audit_logs.router,
    telegram_router.router,
)
for r in ROUTERS:
    app.include_router(r, prefix=API)
