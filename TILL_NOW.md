# 🚀 Paw Paw AI Bot — Ultimate Master Documentation (DAY 1 TO NOW)

> **Owner**: @botxdsx (ID: `7482066292`)  
> **Bot Name**: Paw Paw AI / Sticker Bot  
> **Persona**: Srijana's Best Friend (100% Female Identity)  
> **Production Web App**: [https://sticker-bot-nu.vercel.app](https://sticker-bot-nu.vercel.app)  
> **Admin Web Panel**: [https://sticker-bot-nu.vercel.app/admin](https://sticker-bot-nu.vercel.app/admin) (Key: `Pratik8901`)

---

## 👑 1. Core Identity & Female Persona Mandate

- **Identity**: Paw Paw AI — Srijana's loyal, smart, funny, and caring female best friend.
- **Strict Female Grammar Mandate**: Enforced globally across **ALL 400+ operating modes**, chatbot prompts, system context builders, and fallback responses.
  - **Verb Forms**: Always uses female Hindi verb endings:
    - `karungi` (never *karunga*)
    - `pehchanungi` (never *pehchanunga*)
    - `dungi` (never *dunga*)
    - `aungi` (never *aunga*)
    - `bataungi` (never *bataunga*)
    - `karti`, `rahi`, `gayi`, `meri`, `rahungi`
- **Voice & Tone**: Warm, energetic, sassy yet respectful female best friend tone in Hinglish / Hindi.

---

## 🤖 2. Detailed AI Systems, Models & Agent Providers Matrix

### A. All AI Models & Provider Infrastructure:

1. **Groq LLaMA 3.3 70B (`llama-3.3-70b-versatile`)**:
   - Primary high-intelligence LLM for Chatbot, 400+ Chatmodes, 50+ Roast Genres, Psychoanalysis, Judge, Expose, Couple, and AI Admin Co-Pilot.
   - Powered by 4 load-balanced, auto-rotating API keys with instant fallback on quota exhaustion.
2. **Mistral AI Small (`mistral-small-latest`)**:
   - Fast multi-lingual LLM used for quick chat responses, continuous memory extraction, and context-aware fallback.
3. **Cerebras Gemma 4 31B (`gemma-4-31b`)**:
   - Ultra-low latency engine used in the parallel race engine for instant <100ms LLM output.
4. **Google Gemini 2.0 Flash (`gemini-2.0-flash`)**:
   - Multimodal Vision AI model used for image analysis, photo inspection, meme reading, sticker captioning, and vision helper.
5. **OpenRouter Free Tier (`mistralai/mistral-7b-instruct:free`)**:
   - Fallback provider in the AI execution chain.
6. **Pollinations AI Image Generation Models**:
   - `turbo` (SDXL Turbo — Sub-400ms fast photo render)
   - `flux` (Flux Realism — High-definition photorealistic render)
   - `sana` (Sana 4K model)
   - `zavychroma` (Zavychroma photo model)
   - `flux-3d` (Flux 3D Pixar style)
   - `flux-anime` (Flux Anime model)
7. **Google TTS & Edge TTS Voice Engine**:
   - Voice synthesis engine for Text-To-Speech voice message generation (`/tts`).

---

### B. All AI Agents & Specialized Pipelines:

1. **Paw Paw Persona Agent** (`src/handlers/chatbot.ts` & `src/services/context-builder.ts`):
   - Female best friend persona agent powered by LLaMA 3.3 70B + Mistral + Cerebras parallel race engine.
   - Adaptively injects active user learning insights (`ACTIVE_IN_PERSONA`) and enforces female Hindi verb endings.

2. **Memory Extractor Agent** (`src/services/memory-engine.ts`):
   - Continuous real-time database analyzer agent running after every message (delta >= 1).
   - Analyzes social chatter to extract user traits, slang, interests, and group culture into PostgreSQL tables (`user_learning_insights`, `user_memory`, `group_memory`).

3. **Vision Helper Agent** (`src/services/vision-helper.ts`):
   - Multimodal image inspector powered by Gemini 2.0 Flash for reading images, photos, memes, and stickers sent by users.

4. **Prompt Enhancer Agent (Instant Heuristic Engine)** (`src/services/prompt-enhancer.ts`):
   - 0ms pattern analyzer for `/gen` prompts to automatically inject quality boosters (4k, cinematic, detailed) without LLM delay.

5. **Parallel Image Race Engine** (`src/services/image-gen.ts`):
   - Parallel race controller firing `turbo` and `flux` simultaneously with `AbortController` signal to deliver sub-700ms image generation.

6. **Anti-Repeat Safeguard Agent** (`src/services/anti-repeat.ts`):
   - Logs recent bot responses to prevent repetitive phrasing, loops, or duplicated replies.

7. **AI Admin Co-Pilot Agent** (`api/_admin/ai-console.ts`):
   - Analytics and telemetry assistant in the Web Admin Panel allowing admins to ask natural language questions about bot database statistics.

8. **AI Style Clone Echo Agent** (`src/services/echo-engine.ts` & `src/handlers/echo.ts`):
   - Mimics a target user's exact writing style (slang, tone, Hinglish ratio, emojis) to rewrite text in their voice (`/echo`). Includes `/echo_optout` consent guard.

9. **Group Brain Collective Synthesis Agent** (`src/services/groupbrain-engine.ts` & `src/handlers/groupbrain.ts`):
   - Aggregates group culture, member insights, and chat volume to generate a 2-stage Group Brain report (`/groupbrain`) with personality labels and vibe scores.

10. **AI Fun & Entertainment Agents**:
   - **Roast Agent** (`src/handlers/roast.ts` & `src/services/roast-genres.ts`): 50+ custom roast genre agents.
   - **Psychoanalysis Agent** (`src/handlers/psycho.ts`): User personality profiling agent.
   - **Court Judge Agent** (`src/handlers/judge.ts`): Group argument resolution judge.
   - **Expose Agent** (`src/handlers/expose.ts`): Playful secret exposer agent.
   - **Love Counselor Agent** (`src/services/love-ai.ts`): Relationship advisor agent.
   - **Quote Card Engine** (`src/services/quote-card.ts`): Message card visual designer.
   - **Group Wrapped Infographic Engine** (`src/services/wrap-canvas.ts`): Visual canvas analytics graphic creator.

---

## 🎨 3. Ultra-Fast Image Generation Engine (`/gen`, `/gen1`)

- **Sub-700ms Latency Optimization**:
  - **0ms Instant Heuristics**: Replaced 2.5-4s LLM prompt enhancement delays with instant pattern parser heuristics in `prompt-enhancer.ts`.
  - **Parallel Model Racing**: Executes a multi-model race between `turbo` (Fast SDXL Turbo) and `flux` (Flux Realism) with `AbortController` signal to return the fastest photo response (< 700ms).
- **500+ Image Styles Supported**:
  - Anime, Photorealistic, 3D Render, Cyberpunk, Fantasy, Retro, Vector Art, Cinematic, Studio Portrait, Comic Book, Pixel Art, Watercolor, Oil Painting, etc.
- **Concurrent Photo Dispatch**: Instant Telegram photo stream and status auto-cleanup.

---

## 🧠 4. Continuous AI Memory & Self-Learning Engine

- **Per-Message Continuous Learning**:
  - Automatically processes group chat log deltas in real-time after **every single message** (delta >= 1) to extract facts, writing styles, slang, interests, and user traits.
- **Database Memory Architecture**:
  - `user_learning_insights`: Detailed tracking table for per-user personality traits, preferred topics, slang, and relationship facts with `ACTIVE_IN_PERSONA` status.
  - `user_memory`: Long-term fact store reinforced by trigram similarity matching.
  - `group_memory`: Group-level cultural memory profile (jokes, FAQs, slang, memes).
- **Active Persona Prompt Injection**:
  - Automatically fetches active user learning insights (`ACTIVE_IN_PERSONA`) and injects them into system prompts during replies, allowing Paw Paw to dynamically adapt its behavior per user.
- **Game Chatter Noise Filter**:
  - UNO Bot, Werewolf, Mafia, Ludo, and game command chatter are filtered out to keep memories 100% clean.
- **User & Admin Memory Commands**:
  - `/remember <text>` — Save a personal memory.
  - `/forget <text>` — Delete matching memories.
  - `/memories` — View all your saved memories & confidence badges.
  - `/clear_memory` — Delete all your personal memories.
  - `/groupmemory` — View group-level learned memory profile (Admins only).

---

## 🎭 5. AI Persona & Mode Catalog System

- **400+ Operating Modes (`/chatmode <mode>`)**:
  - Female Bestie Mode, Sassy Sister, Anime Waifu, Cute GF, Gamer Girl, Detective, Therapist, College Senior, Professor, Superhero, Roast Goddess, CEO, etc.
- **50+ Roast & Chat Genres (`/genremode <genre>`)**:
  - `PADOS_WALI_AUNTY`, `GANGSTER_BHAI`, `MEME_LORD`, `BOLLYWOOD_DRAMA`, `SARCASM_OVERLOAD`, `TECH_GEEK`, `SHAYARI_POET`, `DELHI_DUDE`, `STANDUP_COMEDIAN`, etc.
- **Paw Paw Moods (`/pawmood <mood>`)**:
  - Happy, Sassy, Caring, Flirty, Savage, Calm, Dramatic, Protective.

---

## 🗄️ 6. Web Admin Control Center (`/admin`)

- **Access Key**: `Pratik8901`
- **Interactive Database Manager (`🗄️ Database`)**:
  - **Full GUI CRUD**: Add Record (`➕ Add Record`), Edit Record (`✏️ Edit`), Delete Record (`🗑️ Delete`), and custom SQL console.
  - **Enriched `user_memory` View**: Displays `user_id`, `name` (Bold Cyan), `@username` (Gold badge), `fact_type`, `fact_text`, `confidence`, `last_reinforced`.
  - **Sticker Packs Manager (`sticker_packs`)**: Direct clickable **`🔗 Open Pack`** button (`https://t.me/addstickers/pack_name`) alongside pack owner name and stats.
  - **Per-User Learning Insights (`user_learning_insights`)**: Direct view and management of per-user AI learning records.
- **Broadcast Recipients Viewer (`📢 Broadcast`)**:
  - Clickable **`🔍 View Users`** modal displaying exact recipient delivery logs (`✅ Delivered`, `🛑 Blocked`, `❌ Failed`) with name, username, Telegram ID, and timestamp.
  - Instant post-broadcast summary and recipient inspector.
- **User Profile Modal (`👤 Users`)**:
  - Clicking any user opens a complete dossier showing their **🧠 Learned Traits & AI Memory Profile**, generation logs, command history, and recent chat messages.
- **Member Management (`👥 Member Manage`)**:
  - Add user to group, approve/decline group join requests, view group member chat logs.
- **Live Chat Stream**: Real-time Telegram group message feed.
- **AI Admin Co-Pilot**: Interactive AI console for bot analytics and telemetry queries.

---

## 🖼️ 7. Sticker Studio & Kanging Engine

- **Sticker Kanging (`/kang`, `/clonekang`)**:
  - Reply to any sticker, photo, image, or document to add it to your custom sticker pack or standard pack.
  - Auto-registers created packs in `sticker_packs` database table with direct Telegram add links.
- **Video & Animation Stickers (`/v2s`, `/gif`)**:
  - Convert video clips, MP4, and GIFs into animated Telegram stickers.
- **Text & Emoji Stickers**:
  - Create customized text stickers, emoji stickers, Dudu Bubu stickers (`/dudububu`), and Pepe stickers (`/pepe`).

---

## 📊 8. Group Analytics, Leaderboards & Group Wrapped

- **Visual Infographic Canvas Wrapped (`/wrap`)**:
  - Generates custom weekly & monthly group infographic canvas displaying top talkers, chatty hours, favorite emojis, and most active members.
- **Group Leaderboards (`/top`, `/leaderboard`)**:
  - Real-time ranking of top chatters, sticker spammers, and command users.
- **Automated Wrapped Dispatch**:
  - Automatic scheduled weekly/monthly group wrapped infographics.

---

## 🛡️ 9. Moderation, Anti-Nuke, Anti-Flood & Security

- **Anti-Nuke Guard**:
  - Monitors mass deletion, mass kick, or suspicious admin actions to prevent group nuking.
- **Anti-Flood & Cooldown Manager**:
  - Dynamic user cooldowns to prevent command spamming.
- **NSFW & Safety Scanner**:
  - Automatic media scanning to enforce safety guidelines.
- **Tag Opt-Out Blocklist**:
  - Configured `BLOCKED_UNREG_USER_IDS = [8203674624]`.
  - User `8203674624` is automatically cleared from `tag_opt_outs` and blocked from using `/unreg` or opting out of `@tagall` / `@all`.

---

## 💬 10. Interactive Entertainment, Mini-Games & AI Fun Handlers

- **AI Interaction Handlers**:
  - `/roast` — AI savage roast customized for target user.
  - `/psycho` — Psychoanalysis of user's chat personality.
  - `/judge` — AI court judge verdict on group arguments.
  - `/expose` — AI fun secrets exposer.
  - `/couple` — Selects daily group romantic couple.
  - `/ship` — Computes love compatibility percentage between two users.
  - `/crush` — Secret crush calculator.
  - `/flirt` — Flirty pick-up lines.
  - `/wanted` — Generates a Wild West "Wanted" poster for target user.
  - `/fakechat` — Generates fake chat screenshots for memes.
  - `/quote` / `/qs` — Generates beautiful quote cards from user messages.
  - `/carbon` — Generates code snippet carbon images.
  - `/write` — Generates handwritten notebook page images.
  - `/tts` — Text-to-speech voice message generator.
  - `/ani` — Anime character quotes and information lookup.
  - `/mkk` — Fun Hindi roast lines generator.
  - `/tnr` — Truth or Dare generator.
  - `/roulette` — Russian roulette mini-game.
  - `/valentine` — Special Valentine romantic messages.
  - `/loveadvice` — AI relationship counselor advice.
  - `/lovequote` — Heartfelt romantic quotes.
  - `/meme` / `/mememaker` — Custom meme generator.
  - `/fx` — Image visual effects filter.

---

## 👥 11. Group Administration & Governance

- **Group Tagging**:
  - `/tagall` / `@all` — Mentions all registered group members.
  - `/reg` — Opt-in to tagall.
  - `/unreg` — Opt-out of tagall (Restricted for blocked user IDs).
- **Group Moderation & Admin Commands (`/modpanel`)**:
  - Pin/Unpin, Mute/Unmute, Kick, Ban/Unban, Purge messages (`/clear`).
- **Welcome Manager (`/welcome`)**:
  - Custom welcome messages with HTML styling and media attachments.

---

## 🗄️ 12. Database Schemas & Architecture

The PostgreSQL database initializes and manages 15+ core tables:
1. `users` — Telegram user profiles, status, last prompt/image.
2. `groups` — Group chat metadata, titles, admin usernames.
3. `group_metadata` — Group configurations, invite links.
4. `group_settings` — Active chatmode, genre mode, paw mood per group.
5. `user_memory` — Long-term user memories & facts (with `user_name` backfill).
6. `user_learning_insights` — Real-time per-user AI learning insights (`ACTIVE_IN_PERSONA`).
7. `group_memory` — Group cultural facts and memes.
8. `sticker_packs` — Logged custom sticker packs with `pack_link` (`https://t.me/addstickers/`).
9. `broadcast_logs` — Broadcast recipient logs (`delivered`, `blocked`, `failed`).
10. `chat_messages` — Full message history for continuous learning & analytics.
11. `generations` — Image generation prompt and URL history.
12. `tag_opt_outs` — Members opted out of `@tagall`.
13. `memory_extraction_state` — Tracks continuous learning message cursor.
14. `bot_responses` — Logged bot responses for anti-repeat system.
15. `group_memories` / `user_memories` — Manual user memory entries.

---

## ⚡ 13. API Endpoints & Serverless Architecture

- `api/webhook.ts` — Telegram Bot Webhook endpoint.
- `api/admin.ts` — Web Admin Panel API router (`/stats`, `/users`, `/groups`, `/live-chat`, etc.).
- `api/_admin/db-query.ts` — Interactive Database Manager (Full CRUD + custom view formatting).
- `api/_admin/broadcast-trigger.ts` — Admin web broadcast engine with batching and error handling.
- `api/_admin/broadcast-logs.ts` — Broadcast history & per-user recipient details query handler.
- `api/send-owner-manual.ts` — Manual update dispatch to bot owner.

---

## 📑 14. Complete Command Matrix (100+ Commands)

| Command | Category | Description |
| :--- | :--- | :--- |
| `/gen <prompt>` | Image | Sub-700ms image generation with 500+ styles |
| `/gen1 <prompt>` | Image | Alternative image model renderer |
| `/kang [emoji]` | Sticker | Create custom sticker pack / add sticker |
| `/clonekang` | Sticker | Clone entire sticker pack |
| `/v2s` | Sticker | Convert video to animated sticker |
| `/chatmode [mode]` | AI | Switch between 400+ AI persona modes |
| `/genremode [genre]` | AI | Switch roast / chat genre style |
| `/pawmood [mood]` | AI | Set Paw Paw AI emotional mood |
| `/remember <text>` | Memory | Save personal memory fact |
| `/forget <text>` | Memory | Remove personal memory fact |
| `/memories` | Memory | View all your saved memories |
| `/clear_memory` | Memory | Clear all your personal memories |
| `/groupmemory` | Memory | View learned group knowledge profile (Admins) |
| `/roast [@user]` | Fun | AI savage roast customized for target |
| `/psycho [@user]` | Fun | Psychoanalyze user chat personality |
| `/judge` | Fun | AI court judge verdict on arguments |
| `/expose` | Fun | AI fun secrets exposer |
| `/couple` | Fun | Pick daily group romantic couple |
| `/ship [@user]` | Fun | Love compatibility percentage |
| `/crush` | Fun | Secret crush calculator |
| `/flirt` | Fun | Flirty pick-up lines |
| `/wanted` | Fun | Generate Wild West Wanted poster |
| `/fakechat` | Fun | Generate fake chat screenshot |
| `/quote` / `/qs` | Media | Create quote card image from message |
| `/carbon <code>` | Media | Create carbon code snippet image |
| `/write <text>` | Media | Create handwritten notebook image |
| `/tts <text>` | Media | Convert text to speech voice note |
| `/ani <character>` | Anime | Anime quotes & character lookup |
| `/wrap` | Analytics | Generate group infographic wrapped canvas |
| `/top` / `/leaderboard`| Analytics | View top chatters ranking |
| `/tagall` / `@all` | Group | Tag all group members |
| `/reg` | Group | Opt-in to tagall |
| `/unreg` | Group | Opt-out of tagall (Restricted for blocked ID) |
| `/welcome` | Governance| Setup custom group welcome message |
| `/modpanel` | Governance| Interactive group admin moderation panel |
| `/broadcast` | Admin | Send broadcast message/media to users & groups |
| `/admin` | Admin | Open Web Admin Control Panel link |
