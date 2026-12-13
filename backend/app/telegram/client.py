import httpx

from app.config import get_settings


class TelegramClient:
    """Pembungkus tipis Telegram Bot API (https://core.telegram.org/bots/api)."""

    def __init__(self, token: str | None = None, http: httpx.Client | None = None):
        self.token = token or get_settings().telegram_bot_token
        if not self.token:
            raise RuntimeError("SOFEL_TELEGRAM_BOT_TOKEN belum diisi")
        self.http = http or httpx.Client(timeout=35)

    def call(self, method: str, **params) -> dict:
        r = self.http.post(f"https://api.telegram.org/bot{self.token}/{method}", json=params)
        data = r.json()
        if not data.get("ok"):
            raise RuntimeError(f"Telegram {method} gagal: {data.get('description')}")
        return data["result"]

    def send_message(self, chat_id, text: str, buttons: list[list[tuple[str, str]]] | None = None):
        params = {"chat_id": chat_id, "text": text, "parse_mode": "HTML"}
        if buttons:
            params["reply_markup"] = {"inline_keyboard": [
                [{"text": t, "callback_data": d} for t, d in row] for row in buttons]}
        return self.call("sendMessage", **params)

    def edit_message(self, chat_id, message_id: int, text: str):
        return self.call("editMessageText", chat_id=chat_id, message_id=message_id, text=text,
                         parse_mode="HTML")

    def answer_callback(self, callback_id: str, text: str = ""):
        return self.call("answerCallbackQuery", callback_query_id=callback_id, text=text)
