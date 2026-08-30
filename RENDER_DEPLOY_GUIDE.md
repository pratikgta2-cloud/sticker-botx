# 🚀 Render Free 24/7 Deployment & Full Backup Guide

## 📦 1. Full Backup Archive Details

A full standalone backup archive of the entire project has been created:
- **Primary Backup File**: `paw-paw-bot-latest-backup.zip`
- **Dated Snapshot**: `paw-paw-bot-backup-2026-08-30.zip`
- **Environment Secrets Backup**: `ALL_ENV_VARS_BACKUP.env`

To regenerate the backup archive at any time in the future, simply run:
```bash
npm run dev scripts/create-backup.ts
# or
npx tsx scripts/create-backup.ts
```

---

## 🌐 2. Step-by-Step Render Free 24/7 Deployment

Render provides a **100% Free Web Service tier** (512 MB RAM, 0.1 CPU). With our new `src/server.ts` health check server and auto-polling engine, the bot will run 24/7 without Vercel's serverless duration limits.

### Step 1: Push Code to GitHub
Ensure your repository is pushed to your GitHub account (e.g. `https://github.com/your-username/sticker-bot`).

### Step 2: Create Web Service on Render
1. Go to **[dashboard.render.com](https://dashboard.render.com)** and sign in.
2. Click **New +** ➔ **Web Service**.
3. Connect your GitHub repository.
4. Fill in the following service settings:
   - **Name**: `paw-paw-sticker-bot`
   - **Language / Runtime**: `Node`
   - **Branch**: `main` (or your active branch)
   - **Build Command**: `npm install`
   - **Start Command**: `npm run start:render`
   - **Instance Type**: **Free**
   - **Health Check Path**: `/health`

### Step 3: Add Environment Variables on Render
Under **Environment Variables**, click **Add Environment Variable** (or use **Secret File / bulk add**), and paste all keys from `ALL_ENV_VARS_BACKUP.env`:

| Key | Description |
| :--- | :--- |
| `NODE_VERSION` | `20` |
| `BOT_MODE` | `polling` |
| `BOT_TOKEN` | `8758582365:AAG4iiV-EIkCpoMwYCOXw8B7xqaz8ok70Oc` |
| `DATABASE_URL` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `DATABASE_URL_2` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `ARCHIVE_DATABASE_URL` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `GROQ_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `GROQ_API_KEY_BACKUP` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `CEREBRAS_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `NVIDIA_NIM_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `MISTRAL_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `GEMINI_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `POLLINATIONS_IMAGE` | `https://image.pollinations.ai/prompt` |
| `CLOUDFLARE_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `CLOUDFLARE_ACCOUNT_ID` | `19a42ee0741253256926b6a13e4561d0` |
| `FISH_AUDIO_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `TOKENPAPA_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |
| `MIMO_API_KEY` | *(from ALL_ENV_VARS_BACKUP.env)* |

### Step 4: Click Deploy
Click **Create Web Service**. Render will install dependencies and start `src/server.ts`.
- The HTTP server will bind to the assigned port.
- Webhook is automatically cleared and Telegram Polling starts.
- Your bot is instantly active on Telegram!

---

## ⚡ 3. Keeping Render Free Tier Awake 24/7 (No Sleep)

Render Free Web Services go to sleep after 15 minutes of inactivity. To keep your bot awake 24/7 forever:

### Method A: Built-in Keep-Alive Ping
In your Render environment variables, add:
- `RENDER_EXTERNAL_URL`: `https://<your-service-name>.onrender.com`
*(Our server will automatically ping its own `/health` endpoint every 10 minutes to prevent sleeping).*

### Method B: Free UptimeRobot Ping (Recommended)
1. Go to **[uptimerobot.com](https://uptimerobot.com)** (Free).
2. Click **Add New Monitor**:
   - **Monitor Type**: `HTTP(s)`
   - **Friendly Name**: `Paw Paw Bot Render`
   - **URL (or IP)**: `https://<your-service-name>.onrender.com/health`
   - **Monitoring Interval**: Every `5 minutes`
3. Click **Create Monitor**.
UptimeRobot will send an HTTP ping every 5 minutes, ensuring your Render bot **never goes to sleep and stays online 24/7 for free!**
