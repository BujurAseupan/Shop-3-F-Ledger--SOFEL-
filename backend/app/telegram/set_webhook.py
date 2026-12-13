"""Daftarkan URL webhook ke Telegram secara manual.

Di Render tidak perlu: server mendaftarkan webhook sendiri saat start
(memakai RENDER_EXTERNAL_URL).

    python -m app.telegram.set_webhook https://sofel-api.onrender.com/api/v1/telegram/webhook
"""

import sys

from app.config import get_settings
from app.telegram.client import TelegramClient


def main():
    if len(sys.argv) != 2 or not sys.argv[1].startswith("https://"):
        raise SystemExit("Pakai: python -m app.telegram.set_webhook https://domain/api/v1/telegram/webhook")
    register_webhook(sys.argv[1])
    print("Webhook terdaftar.")


def register_webhook(url: str, client: TelegramClient | None = None) -> None:
    (client or TelegramClient()).call(
        "setWebhook", url=url, secret_token=get_settings().telegram_secret_token,
        allowed_updates=["message", "callback_query"])


if __name__ == "__main__":
    main()
