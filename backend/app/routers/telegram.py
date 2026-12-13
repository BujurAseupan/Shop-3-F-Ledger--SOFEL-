import hmac
import logging

from fastapi import APIRouter, Header, HTTPException, Request, status

from app.config import get_settings
from app.deps import DB

log = logging.getLogger(__name__)
router = APIRouter(prefix="/telegram", tags=["Telegram"])

_client = None


def get_client():
    global _client
    if _client is None:
        from app.telegram.client import TelegramClient
        _client = TelegramClient()
    return _client


@router.post("/webhook", include_in_schema=False)
async def webhook(request: Request, db: DB,
                  x_telegram_bot_api_secret_token: str | None = Header(default=None)):
    """Dipanggil server Telegram. Diamankan dengan secret token yang didaftarkan saat setWebhook."""
    s = get_settings()
    if not s.telegram_bot_token or not s.telegram_webhook_secret:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if not hmac.compare_digest(x_telegram_bot_api_secret_token or "", s.telegram_webhook_secret):
        raise HTTPException(status.HTTP_403_FORBIDDEN)
    update = await request.json()
    from app.telegram.bot import Bot
    try:
        Bot(db, get_client()).handle_update(update)
    except Exception:
        # Tetap balas 200 agar Telegram tidak mengulang update yang sama terus-menerus
        log.exception("Gagal memproses update Telegram")
        db.rollback()
    return {"ok": True}
