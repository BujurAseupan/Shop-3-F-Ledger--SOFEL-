"""Daftarkan URL webhook ke Telegram (untuk deploy).

    python -m app.telegram.set_webhook https://sofel-api.onrender.com/api/v1/telegram/webhook
"""

import sys

from app.config import get_settings
from app.telegram.client import TelegramClient


def main():
    if len(sys.argv) != 2 or not sys.argv[1].startswith("https://"):
        raise SystemExit("Pakai: python -m app.telegram.set_webhook https://domain/api/v1/telegram/webhook")
    secret = get_settings().telegram_webhook_secret
    if not secret:
        raise SystemExit("Isi SOFEL_TELEGRAM_WEBHOOK_SECRET dulu")
    TelegramClient().call("setWebhook", url=sys.argv[1], secret_token=secret,
                          allowed_updates=["message", "callback_query"], drop_pending_updates=True)
    print("Webhook terdaftar.")


if __name__ == "__main__":
    main()
