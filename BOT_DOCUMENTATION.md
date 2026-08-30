# 🐱 Paw Paw Bot — Ultimate Technical Documentation & AI Agent Architecture

Welcome to the definitive developer guide and technical architecture documentation for **Paw Paw Bot** (@PawPawKitten_bot).

Paw Paw Bot is a high-performance, feature-packed Telegram assistant built using **TypeScript** and the **grammY** framework, running locally via **Node.js/tsx**, and deployed globally using **Vercel Serverless Functions** backed by a **Serverless PostgreSQL database**.

---

## 📂 1. Project Directory Layout & File Structure

A clean, modular organization guarantees that logic is segmented logically:

```
sticker-bot/
├── api/                            # Vercel Serverless Function Endpoints
│   ├── webhook.ts                  # Main Telegram update gateway
│   └── admin/                      # Admin panel management APIs
├── src/
│   ├── bot.ts                      # Bot initializer, middleware registry, command router
│   ├── config.ts                   # Environment variables and configuration keys
│   ├── db/
│   │   ├── index.ts                # Database query layer & models
│   │   └── migrate.ts              # Database schema migration executor
│   ├── handlers/                   # Feature request logic & controllers
│   │   ├── admin.ts                # Admin commands, callbacks, and global broadcast engines
│   │   ├── afk.ts                  # Away-from-keyboard state hooks & mentions interception
│   │   ├── chatbot.ts              # Sassy AI chatbot handler & mood middleware
│   │   ├── clear.ts                # User conversational logs context clearer
│   │   ├── cooldown.ts             # Cooldown registry & rate-limit check middleware
│   │   ├── fun.ts                  # Entertainment games (Rizz, Shayari, Rap, Story, Vibe)
│   │   ├── gen.ts                  # Image generation controller
│   │   ├── roast.ts                # Savage contextual roast engine
│   │   ├── quote.ts                # Message forwarding cards & Quotly generation
│   │   ├── wanted.ts               # Western wanted poster graphic creator
│   │   └── welcome.ts              # New member AI-generated greeting/goodbye cards
│   ├── services/                   # Media synthesis & API integration engines
│   │   ├── ai-client.ts            # Parallel "Race Mode" AI completions client
│   │   ├── chat-history.ts         # In-memory history caching engine
│   │   ├── fun-ai.ts               # AI system templates and completion routers
│   │   ├── handwriting.ts          # Custom node-canvas graphic notebook renderer
│   │   ├── insta-reel.ts           # Automatic Instagram Reel downloader engine
│   │   ├── prompt-enhancer.ts      # LLM Prompt Router & prompt expansion engine
│   │   ├── sticker.ts              # Sharp-based WebP media synthesis engine
│   │   └── text-sticker.ts         # Node-canvas text-to-sticker renderer
│   └── utils/                      # Helper libraries & shared modules
│       ├── auto-delete.ts          # Automatic temporary message scheduler
│       ├── commands-list.ts        # Telegram bot menu command declarations
│       └── keyboard.ts             # Dynamic inline keyboards & control panels
```

---

## 🤖 2. The AI Agent & Persona Directory

The bot's interactive character features are driven by specialized **AI Agents**. Each agent possesses custom system prompts, target models, temperature settings, and behavioral constraints:

```
                  ┌──────────────────────────────────────────────┐
                  │          AI CLIENT / SERVICE LAYER           │
                  └──────────────────────┬───────────────────────┘
                                         ▼
                 ┌───────────────────────────────────────────────┐
                 │    callAIRace() - Multi-Provider Race Mode    │
                 │    (Groq Llama 3.3  vs  Cerebras Gemma 4)    │
                 └───────────────────────┬───────────────────────┘
                                         │
        ┌───────────────┬────────────────┼───────────────┬───────────────┐
        ▼               ▼                ▼               ▼               ▼
 ┌─────────────┐ ┌─────────────┐  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
 │  PAW PAW    │ │   SAVAGE    │  │   KALESH    │ │    SQUAD    │ │   PSYCHO    │
 │ CHAT AGENT  │ │ ROAST AGENT │  │ JUDGE AGENT │ │ PEPE AGENT  │ │ SCAN AGENT  │
 └─────────────┘ └─────────────┘  └─────────────┘ └─────────────┘ └─────────────┘
```

### 🐱 A. Paw Paw Chat Agent (`/gpt`)
- **Role**: Sassy, dry-witted kitten group member.
- **Tone/Style**: Speaks naturally in **Hinglish** (Hindi written in English alphabets) mixed with Gen-Z/gaming slang. Sarcastic, dry, lazy, but cute.
- **AI Model**: *Llama 3.3 70B (Groq)* or *Gemma 4 31B (Cerebras)*.
- **Context Handling**: Receives the last 300 group chat messages to match the group's current vibe and contextually reference members.
- **Implementation**: Runs automatically via `chatbotMiddleware` whenever the bot's username or nickname `"paw paw"` is mentioned.

### 💀 B. Savage Roast Agent (`/roast`)
- **Role**: A brutal, dark stand-up comedian and roast master (inspired by Munawar Faruqui & Zakir Khan).
- **Tone/Style**: Cruel, witty, and soul-crushing. Strictly avoids raw abuse/gaali, choosing instead to dismantle the user's personality.
- **Formatting**: Structurally emits output using HTML tags (`<b>`, `<i>`) representing:
  1. A bold, dark opener.
  2. Substantial build-up paragraphs referencing actual target user messages.
  3. Desi comparisons and structural metaphors (Zomato, Swiggy, Swaraj, Sharma ji ka beta).
  4. A final bold nuclear punchline.
- **Constraints**: Enforces a strict **5 to 9 lines** length limit.
- **Context Handling**: Parses up to **150 messages** from group history to construct surgical burns.

### ⚖️ C. Kalesh Settler Agent (`/judge`)
- **Role**: A corrupt, opinionated, and highly sarcastic Indian judge.
- **Tone/Style**: Funny, dramatic, and completely biased.
- **AI Model**: *Llama 3.3 70B (Groq)*.
- **Logic**: Reads the arguments/chat history between two users, determines who is "wrong", and delivers a hilarious verdict along with mock sentences (e.g. "Iske phone se Instagram delete kiya jaye").

### 🐸 D. Squad Reviewer / Pepe Agent (`/pepe`)
- **Role**: A toxic review board rating the active group chat members.
- **Tone/Style**: Satirical, comparative, and cat-centric.
- **Logic**: Evaluates the list of active members in the chat log and assigns mock statuses like:
  - **MVP**: The member carrying the chat.
  - **Bottom Fragger**: The member sending absolute cringe.
  - **Simp of the Week**: The member constantly seeking attention.

### 🧠 E. Psycho Profiler Agent (`/psycho`)
- **Role**: An unhinged, sarcastic clinical psychologist.
- **Tone/Style**: Clinical but extremely insulting, structured like a psychiatric evaluation report.
- **Logic**: Processes all recorded messages sent by a targeted user, outlines their psychological "red flags", matches them to a diagnostic category, and outputs a detailed profile card.

### 🕵️ F. Dark Expose Agent (`/expose`)
- **Role**: A forensic detective exposing secret lies.
- **Tone/Style**: Dramatic, sensationalist ("CHOCKING EXPOSE!").
- **Logic**: Cross-references the targeted user's statements in the chat history, locates logical contradictions, and synthesizes a funny report detailing their "fake lifestyle".

### 🎨 G. Prompt Router / Enhancer Agent (`enhancePrompt`)
- **Role**: An image generation prompt engineer.
- **Tone/Style**: Strict JSON responder.
- **AI Model**: *Mistral Small Latest* (primary) or *Llama 3.3 70B* (backup).
- **Logic**: Evaluates user input for `/gen`.
  - **PRESERVE Mode**: If user specifies text (e.g., "write my name"), the agent locks the text, adds typography rendering tags, and disables built-in generation modifiers.
  - **ENHANCE Mode**: If purely artistic, it expands the prompt into a rich, detailed composition outlining lens profiles, lighting, colors, and camera angle instructions.

---

## ⚙️ 3. Technical Logic & Media Pipelines

### 🔄 The Dual-Layer Webhook Flow (`api/webhook.ts`)
1. **Deduplication**: Webhook retries are common on serverless architectures. 
   - First, the incoming `update_id` is run against an **in-memory Set** (instantaneous).
   - Second, it's inserted into the PostgreSQL `processed_updates` table (cross-instance validation).
   - Any duplicate is immediately answered with `200 OK` to end the retries.
2. **Synchronous Execution**: The handler runs `await bot.handleUpdate(req.body)` synchronously before returning the response. This ensures Vercel's serverless environment does not suspend execution mid-process.

### 🖼️ Sharp Media Synthesis Pipeline (`src/services/sticker.ts`)
Converts raw generated photos to Telegram WebP specifications:
1. Downloads photo buffer.
2. Resizes it to fit within a `512x512` box using **Sharp**.
3. Adds transparent padding to align borders.
4. Optimizes and compresses the buffer into WebP format under `512 KB`.

### ✍️ Handwriting Canvas Render Engine (`src/services/handwriting.ts`)
Renders text onto lined paper to simulate real notebook writing:
- Uses **Node-Canvas** to draw custom hand-drawn fonts (`PermanentMarker-Regular`).
- Injects variable line-skews (jitter/tilt) and randomized ink color variations (`#1a237e`, `#1b1b2f`) to give a human, non-digital writing layout.
- Outputs a high-quality PNG representation of a notebook.

### 🎬 Animation Engine (`src/services/anim-*.ts`)
The `/ani` command compiles free-form user text into an animation and renders it as a
Telegram video sticker. Nine modules, all free/local — no paid API anywhere in the path.

**Compile:** `anim-spec.ts` turns text into an `AnimSpec` via three layers, in order of
preference: a **director style** if the text names one (`sigma`, `rage`, `vaporwave`), then the
**LLM** (Groq vs Cerebras race) authoring the whole spec as JSON, then a **keyword matcher**
that reads English and Hinglish. Every field is clamped by `validateSpec`, so a malformed model
reply can never produce an invalid animation, and `/ani` still works with every provider down.

**Expand:** `anim-ir.ts` defines the keyframe IR — `Keyframe` + 12 easing curves
(`back`, `elastic`, `bounce`, `spring`, …). `anim-presets.ts` expands each of the 17 motion
types into keyframes for one cycle, packs N cycles into the loop, and stacks up to 3 layers by
sampling them onto a shared grid. `closeLoop()` mirrors t=0 onto t=1 so every loop is seamless.

**Decode source:** `anim-source.ts` accepts stills *and* animated input (video stickers, GIFs,
MP4). One subtlety carries the whole feature: ffmpeg's **native vp9 decoder silently drops the
alpha side-stream**, so a transparent WebM sticker would come back with a black box behind it.
Decoding must go through `-c:v libvpx-vp9`, which is tried first, with the default decoder as
the fallback for GIF/MP4 that libvpx cannot open. Lottie `.tgs` stickers are rejected with an
explanation — they need a vector renderer that does not run free on serverless.

**Render:** `anim-render.ts` splits the work — **Sharp** does colour (hue cycling, glows,
glitch/VHS splits, duotone) because it is fast and alpha-safe; **node-canvas** does geometry,
deformation, scene layers, particles and text because one canvas pass per frame beats a stack
of Sharp composites. Colour variants are keyed and cached, so a 40-frame rainbow costs 12 Sharp
pipelines instead of 40 — and with an animated source the key includes the source frame index,
which is what makes animated input affordable.

`fitSubjectTrack()` sizes the subject by sampling the actual keyframe track (144 samples) rather
than guessing from motion *types*, so it stays correct for LLM-authored motion no preset emits.
When a stack is too greedy to fit (spin + zoom + bounce + jelly), it **damps travel distance**
rather than clipping the subject or shrinking it into a postage stamp.

**Deform:** `anim-deform.ts` warps the subject by slicing it into 28 overlapping strips and
drawing each with its own offset / scale / rotation — canvas `drawImage` is affine-only, so
this is how `jelly`, `wave`, `twist`, `tilt3d`, `liquid`, `bulge` and `ripple` are possible.

**Scene:** `anim-scene.ts` draws 11 backgrounds and 8 overlay effects. Two compositing rules
keep the result a *sticker* rather than an opaque square: backgrounds are masked to a disc via
`destination-out` so the corners stay transparent, and full-canvas overlays (`flashframes`,
`scanlines`, `chromatic`) composite with `source-atop` so they only tint pixels already drawn.

**Encode:** `anim-encode.ts` writes VP9 with `-pix_fmt yuva420p -auto-alt-ref 0` — both flags
are mandatory, as libvpx discards alpha without the second — then walks a size-guard ladder
(crf 34 → 44 → 52 + fps drop → 60 + shorter) until the result fits Telegram's 256 KB cap.

**Cache:** `anim-cache.ts` keys on `sha1(file_unique_id + spec)` and stores the returned
Telegram `file_id`, so a repeat request becomes one `sendSticker` instead of ~20 s of render.
It also holds the per-user daily quota.

### ⬇️ Instagram Interception Pipeline (`src/services/insta-reel.ts`)
- Monitors chats via regular expressions matching `instagram.com/reel/`.
- Spawns the downloader using `btch-downloader` to fetch the raw video file.
- Automatically pushes the video stream onto Telegram, allowing users to watch without navigating off-app.

---

## 🗄️ 4. Database Schema & Persistence Layer

The PostgreSQL database maintains stats, tracking, and transactional histories:

```sql
-- 1. processed_updates: Webhook duplicate checker
CREATE TABLE IF NOT EXISTS processed_updates (
  update_id BIGINT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. users: Central user records & prompt tracking
CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY,
  telegram_id BIGINT NOT NULL UNIQUE,
  username TEXT,
  first_name TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  last_image_url TEXT,
  last_enhanced_prompt TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. bot_sent_messages: Message references for bulk deletes (/rem)
CREATE TABLE IF NOT EXISTS bot_sent_messages (
  chat_id BIGINT NOT NULL,
  message_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (chat_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_bot_sent_messages_chat_id ON bot_sent_messages (chat_id, message_id DESC);

-- 4. user_threads: Conversational history database logs
CREATE TABLE IF NOT EXISTS user_threads (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  chat_id BIGINT NOT NULL,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_threads_lookup ON user_threads (chat_id, user_id, id DESC);

-- 5. group_moods: Sassy AI chat mood variables
CREATE TABLE IF NOT EXISTS group_moods (
  chat_id BIGINT PRIMARY KEY,
  mood TEXT,
  expires_at TIMESTAMPTZ
);
```

---

---

## 🏎️ 5. AI Client "Race Mode" Architecture (`src/services/ai-client.ts`)

Serverless functions on Vercel have a strict execution ceiling. To ensure AI generation never triggers timeouts:
- **`callAIRace()`**: Fires API calls simultaneously to all active configurations (Groq, Mistral, Cerebras).
- Uses **`Promise.any()`** to resolve the moment the first provider succeeds.
- Immediately calls **`AbortController.abort()`** on the losing requests to prevent resource waste.
- Implements secondary fallback loops if all parallel connections trigger errors.

---

## 📖 6. Complete Dictionary of Commands, Handlers, & Middlewares

Below is the complete list of all command functions, handler triggers, and middlewares configured in the bot's architecture:

### 🎮 Command Handlers (A-Z)

1. `/8ball` (`eightBallHandler`): Answers user questions using randomized, custom Magic 8-Ball predictions.
2. `/admin` (`adminHandler`): Launches the admin panel keyboard for verified bot administrators.
3. `/all` / `/everyone` (`tagAllHandler`): Iterates over the group's active member list in the database and pings everyone.
4. `/ani` / `/animate` (`aniHandler`): Compiles free-form text into an animated WebM sticker from a replied photo, static sticker, video sticker, GIF or video — or generates the base image itself when nothing is replied to. `/anistyles` lists the 15 director styles. The reply is the sticker alone — no keyboard attached.
5. `/afk` (`afkHandler`): Sets user as "Away From Keyboard" with a custom note; automatically notifies other users if they are tagged, and resets AFK when the user types a message.
5. `/broadcast` (`broadcastHandler`): Admin command to send a text broadcast to all registered bot users in the database.
6. `/chatmode` (`chatmodeHandler`): Configures and changes active chatbot modes in group environments.
7. `/check` (`checkHandler`): Admin debugging tool to query database stats and user settings.
8. `/clear` / `/reset` (`clearHandler`): Purges user conversational logs from the `user_threads` database to refresh context.
9. `/clonekang` (`cloneKangHandler`): Clones a complete sticker pack into a custom target pack.
10. `/commentary` (`commentaryHandler`): Compiles last 15 group messages and generates cricket commentator style Hinglish narrations.
11. `/couple` (`coupleHandler`): Crowns the daily couple of the day from active chat logs.
12. `/crush` (`crushHandler`): Humorous engine calculating matches and affinity levels for a user's crush.
13. `/dare` (`dareHandler`): Spits out random party dare assignments to users.
14. `/dubu` (`dubuHandler`): Sends matching Dudu-Bubu cartoon stickers using emotional tags (e.g. `/dubu sad`).
15. `/emoji` (`emojiHandler`): Converts word prompts to custom styled emoji stickers.
16. `/expose` (`exposeHandler`): Exposes lies and contradictions of a target user using history logs.
17. `/fakechat` (`fakechatHandler`): Dynamically composites custom mock Telegram chat stickers.
18. `/flirt` (`flirtHandler`): Generates a random, witty desi flirting line.
19. `/gen` (`genHandler`): Optimizes prompts using Llama 3.3 70B and generates high-fidelity images via FLUX (Pollinations AI).
20. `/gen1` (`gen1Handler`): Converts the last user-generated AI image into a WebP sticker conforming to Telegram specs.
21. `/gpt` (`gptHandler`): Interacts with Paw Paw AI kitten using Cerebras/Groq.
22. `/help` (`helpHandler`): Opens the interactive bot help directory.
23. `/judge` (`judgeHandler`): Act as a corrupt Indian judge to resolve group argument conflicts.
24. `/kang` (`kangHandler`): Copies/steals the replied sticker into a custom pack on behalf of the user.
25. `/leaderboard` (`leaderboardHandler`): Shows the list of active users ranked by total messages sent.
26. `/loveadvice` (`loveadviceHandler`): Evaluates relationship queries and delivers funny/supportive advice.
27. `/lovequote` (`lovequoteHandler`): Generates romantic quotes.
28. `/meme` (`memeHandler`): Autogenerates funny caption context for replied-to images.
29. `/mmf` (`mmfHandler`): Overlays top caption text onto a replied-to image.
30. `/mms` (`mmsHandler`): Overlays bottom caption text onto a replied-to image.
31. `/mkk` (`mkkHandler`): Mock calculator command that gives humorous evaluation results.
32. `/mycount` (`mycountHandler`): Shows message count statistics for the sender.
33. `/off` (Command): globally disables command execution (owner only).
34. `/on` (Command): globally enables command execution (owner only).
35. `/pawmood` (`pawmoodHandler`): Sets the mood metrics of the AI chat bot.
36. `/pepe` (`pepeHandler`): Pepe/Squad Review Agent rates active users in the group scoreboard style.
37. `/psycho` (`psychoHandler`): Evaluates user messages to build a satirical psychiatric evaluation report.
38. `/quote` (`quoteHandler`): Renders quote cards with custom backdrops.
39. `/qts` (`qtsHandler`): Creates Quotly-styled message bubble stickers from replied messages.
40. `/random` (`randomHandler`): Picks a surprise command from the bot's features pool.
41. `/rap` (`rapHandler`): Raps a custom diss track targeting the user.
42. `/rem` (Command): Bulk deletes the last N messages sent by the bot (owner/admin only).
43. `/rizz` (`rizzHandler`): Generates random smooth/cringe pickup lines.
44. `/roast` (`roastHandler`): Savage Roast Agent builds contextual Hinglish roasts (5-9 lines) using chat history.
45. `/roulette` (`rouletteHandler`): Group Russian roulette game with mock trigger pulls.
46. `/run` (`runHandler`): Evaluates/runs code dynamically (owner/admin developer tool).
47. `/shayari` (`shayariHandler`): AI Shayari Agent writes custom rhyming couplets based on prompts.
48. `/ship` (`shipHandler`): Matches two users and calculates compatibility indices.
49. `/start` (`startHandler`): Welcomes users and launches the home dashboard interface.
50. `/story` (`storyHandler`): Starts or continues collaborative community storytelling.
51. `/sync` (Command): Synchronizes bot menus and parameters directly with Telegram API servers.
52. `/tnr` (`tnrHandler`): Searches Tenor database and sends matched animated GIF stickers in WebM format.
53. `/video2sticker` (`video2stickerHandler`): Converts raw video clips (mp4/gif) to WebM animated sticker formats.
54. `/vibe` (`vibeHandler`): Vibe Check evaluates user behavior and returns vibe status reports.
55. `/voice` (`voiceHandler`): Speaks input text using Edge TTS engines.
56. `/voices` (`voicesHandler`): Displays list of available voice language/accent engines.
57. `/wanted` (`wantedHandler`): Composites target user's face onto a Western Wanted poster.
58. `/wri` (`writeHandler`): Direct proxy communication tool allowing administrators to text users via the bot.
59. `/write` (`handwritingHandler`): Notebook handwriting canvas generator (renders realistic handwriting on notebook paper).

---

### ⚙️ System Middlewares & Background Listeners

1. **`cooldownMiddleware`**: Global rate limiter enforcing per-user command limits and concurrent execution safety guards.
2. **`chatHistoryMiddleware`**: Caches the last 300 group messages in-memory to provide AI feeds.
3. **`chatbotMiddleware`**: Automatic gateway triggering the sassy AI chat persona when the bot is replied to or mentioned.
4. **`messageCounterMiddleware`**: Passive message listener that indexes active user statistics for leaderboard counts.
5. **`autoReactMiddleware`**: Intercepts chat patterns to automatically push emoji reactions.
6. **`handleAfkReturn` / `handleAfkMention`**: Hooks verifying AFK variables on users, automatically handling greeting alerts on returns or warnings on mentions.
7. **`checkAndSendDailyCouple`**: Triggered on daily loops to calculate and compile matches for groups.
8. **`resetDailyCounts`**: Cron/scheduler resetting stats counters at midnight.
9. **`welcomeHandler` / `goodbyeHandler` / `chatMemberJoinHandler`**: Group hooks monitoring members entry/leaving events to dynamically render AI greeting/farewell panels.
10. **Instagram Link Interceptor**: Auto-downloads and embeds Instagram Reels without command triggers.

