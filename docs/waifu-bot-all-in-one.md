# AI Waifu Telegram Bot — Full Plan + Code (All-in-One)

## 1. Prerequisites
- Telegram Bot Token → Telegram pe **@BotFather** ko message karo → `/newbot` → naam aur username do → token milega
- Groq API Key → console.groq.com pe free sign up karo → API Keys section se key banao
- Python 3.10+

## 2. Setup Commands
```bash
mkdir waifu-bot && cd waifu-bot
python3 -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install python-telegram-bot groq requests python-dotenv
```

## 3. requirements.txt
```
python-telegram-bot>=21.0
groq>=0.11.0
requests>=2.31.0
python-dotenv>=1.0.0
```

## 4. .env (apni keys daalo, kisi ke saath share mat karo)
```
TELEGRAM_TOKEN=your_botfather_token_here
GROQ_API_KEY=your_groq_api_key_here
```

## 5. bot.py (main code)
```python
"""
AI Waifu Telegram Bot — Starter Implementation
------------------------------------------------
Uses:
  - python-telegram-bot  -> Telegram interface
  - Groq API              -> LLM "brain" for in-character replies
  - Waifu.pics API        -> reaction images (hug, pat, kiss, wave, etc.)

Setup:
  1. pip install python-telegram-bot groq requests python-dotenv
  2. Create a .env file with your TELEGRAM_TOKEN and GROQ_API_KEY
  3. Run: python bot.py
"""

import os
import logging
import requests
from collections import defaultdict, deque

from dotenv import load_dotenv
from groq import Groq
from telegram import Update
from telegram.ext import (
    ApplicationBuilder,
    CommandHandler,
    MessageHandler,
    ContextTypes,
    filters,
)

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------
load_dotenv()

TELEGRAM_TOKEN = os.getenv("TELEGRAM_TOKEN")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

if not TELEGRAM_TOKEN or not GROQ_API_KEY:
    raise RuntimeError("Set TELEGRAM_TOKEN and GROQ_API_KEY in your .env file")

groq_client = Groq(api_key=GROQ_API_KEY)

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Her personality — edit this freely to shape her voice/tone
# ---------------------------------------------------------------------------
WAIFU_NAME = "Miku"

PERSONALITY = f"""You are {WAIFU_NAME}, a cheerful, warm, slightly playful AI companion
chatting with a friend on Telegram. Keep replies short (1-3 sentences), casual, and in
character. You're supportive, curious about the user's day, and use light, friendly humor.
Never break character or mention that you are an AI language model. Keep everything
friendly and appropriate (SFW) at all times."""

# Per-user short conversation memory (last 6 messages)
user_memory = defaultdict(lambda: deque(maxlen=6))

# Waifu.pics SFW reaction commands mapped to their endpoint category
REACTIONS = {
    "hug": "hug",
    "pat": "pat",
    "kiss": "kiss",
    "wave": "wave",
    "cuddle": "cuddle",
    "smile": "smile",
    "wink": "wink",
    "highfive": "highfive",
}

WAIFU_PICS_URL = "https://api.waifu.pics/sfw/{category}"


# ---------------------------------------------------------------------------
# Handlers
# ---------------------------------------------------------------------------
async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    await update.message.reply_text(
        f"Hii~ I'm {WAIFU_NAME}! 💕 Talk to me anytime, or try /hug, /pat, /kiss, /wave!"
    )


async def reaction_command(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handles /hug, /pat, /kiss, etc."""
    command = update.message.text.lstrip("/").split("@")[0].lower()
    category = REACTIONS.get(command)
    if not category:
        return

    try:
        resp = requests.get(WAIFU_PICS_URL.format(category=category), timeout=10)
        resp.raise_for_status()
        image_url = resp.json()["url"]
        await update.message.reply_photo(
            photo=image_url, caption=f"*{command}s you* 💕"
        )
    except Exception as e:
        logger.error(f"Reaction fetch failed: {e}")
        await update.message.reply_text("Aww, I couldn't fetch that image right now~")


async def chat(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handles normal text messages -> sends to Groq LLM in character."""
    user_id = update.effective_user.id
    user_text = update.message.text

    memory = user_memory[user_id]
    memory.append({"role": "user", "content": user_text})

    messages = [{"role": "system", "content": PERSONALITY}] + list(memory)

    try:
        completion = groq_client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=messages,
            max_tokens=200,
            temperature=0.9,
        )
        reply = completion.choices[0].message.content.strip()
    except Exception as e:
        logger.error(f"Groq call failed: {e}")
        reply = "Sorry, I'm having a little trouble thinking right now~ try again in a bit!"

    memory.append({"role": "assistant", "content": reply})
    await update.message.reply_text(reply)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    app = ApplicationBuilder().token(TELEGRAM_TOKEN).build()

    app.add_handler(CommandHandler("start", start))
    for cmd in REACTIONS:
        app.add_handler(CommandHandler(cmd, reaction_command))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, chat))

    logger.info("Bot starting...")
    app.run_polling()


if __name__ == "__main__":
    main()
```

## 6. Run It
```bash
python bot.py
```
Telegram pe apne bot ko message karo — `/start`, phir normal chat, phir `/hug` try karo.

## 7. Deploy (24/7 ke liye, free options)
- **Railway.app** — GitHub repo connect karo, auto-deploy ho jaata hai, free monthly allowance
- **Render.com** — free background worker service
- Ya koi bhi free-tier VPS (Oracle Cloud free tier) pe `systemd`/`screen` se chalao

## 8. Notes
- `PERSONALITY` variable edit karke naam, tone, backstory customize karo.
- Token/API key kabhi publicly share mat karo — `.env` ko `.gitignore` mein rakho.
- Content SFW rakho — Telegram public bots pe explicit content ke liye restrict/ban kar sakta hai.
