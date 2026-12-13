import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import audit_logs, auth, cups, expenses, jne, menu, reports, sales, shifts, users
from app.routers import settings as settings_router
from app.routers import telegram as telegram_router

settings = get_settings()

# URL request Telegram berisi token bot; jangan sampai tercetak di log server
logging.getLogger("httpx").setLevel(logging.WARNING)

app = FastAPI(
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
