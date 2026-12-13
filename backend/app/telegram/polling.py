"""Mode polling untuk dev lokal (tidak perlu URL publik).

    python -m app.telegram.polling

Menghapus webhook yang terdaftar lalu mengambil pesan dengan getUpdates.
PERHATIAN: jangan jalankan ini bila bot yang sama sudah di-deploy (Render), karena
webhook server demo akan terhapus sampai server itu restart.
"""

import logging
import time

from app.database import SessionLocal
from app.telegram.bot import Bot
from app.telegram.client import TelegramClient


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    # URL request Telegram berisi token bot; jangan sampai tercetak di log
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    client = TelegramClient()
    me = client.call("getMe")
    client.call("deleteWebhook")
    print(f"Bot @{me['username']} berjalan (polling). Ctrl+C untuk berhenti.")
    offset = None
    while True:
        try:
            params = {"timeout": 30, "allowed_updates": ["message", "callback_query"]}
            if offset is not None:
                params["offset"] = offset
            for upd in client.call("getUpdates", **params):
                offset = upd["update_id"] + 1
                with SessionLocal() as db:
                    try:
                        Bot(db, client).handle_update(upd)
                    except Exception:
                        logging.exception("Gagal memproses update")
        except KeyboardInterrupt:
            break
        except Exception as e:
            logging.warning("Polling error: %s; coba lagi 5 detik", e)
            time.sleep(5)


if __name__ == "__main__":
    main()
