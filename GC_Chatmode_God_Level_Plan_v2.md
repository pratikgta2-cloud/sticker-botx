# GC Chat Mode — God Level Advanced Plan (v2: Self-Learning + Clean Language)

> Goal: Bot GC me bilkul insaan jaisa naturally baat kare, time ke saath group ke style/tone se khud seekhta rahe (self-learning), topic pe tika rahe, repeat na kare, sahi length me reply de — lekin kabhi bhi gaali/abusive/bad words use na kare, chahe group me log gaali de rahe ho.

---

## 1. Overall Architecture

```
GC Message aata hai
      │
      ▼
[Message Listener] ── har message DB me store, + "learning signals" extract (niche section 5)
      │
      ▼
[Trigger Check] ── reply karna hai ya nahi (mention/reply/keyword/random chance)
      │ (nahi → sirf store + learn, reply skip)
      ▼
[Context Builder] ── last N messages + group ka "learned style profile" fetch
      │
      ▼
[Round Robin API Picker] ── Apinex 9 keys me se next available key
      │
      ▼
[Prompt Composer] ── system prompt + context + learned style + anti-repeat + word-limit + clean-language rule
      │
      ▼
[LLM Call]
      │
      ▼
[Post-Processor] ── length trim, repetition check, PROFANITY FILTER (strict), banned-phrase filter
      │
      ▼
Bot GC me reply bhejta hai + reply DB me log + learning update
```

---

## 2. Database Schema

### Table: `messages`
| Column | Type | Notes |
|---|---|---|
| id | INTEGER PK | |
| chat_id | BIGINT | group id |
| user_id | BIGINT | sender id |
| username | TEXT | |
| message_text | TEXT | raw message |
| is_bot | BOOLEAN | |
| timestamp | DATETIME | |

### Table: `bot_replies_log`
| Column | Type | Notes |
|---|---|---|
| chat_id | BIGINT | |
| reply_text | TEXT | |
| reply_hash | TEXT | normalized hash (anti-repeat ke liye) |
| timestamp | DATETIME | |

### Table: `api_keys_pool`
| Column | Type | Notes |
|---|---|---|
| key_id | INTEGER PK | |
| api_key | TEXT | |
| last_used | DATETIME | |
| fail_count | INTEGER | |
| cooldown_until | DATETIME | |

### Table: `group_style_profile` (SELF-LEARNING ke liye naya)
| Column | Type | Notes |
|---|---|---|
| chat_id | BIGINT PK | |
| common_phrases | JSON | frequently used safe slang/phrases is group ke |
| common_emojis | JSON | group me popular emojis |
| avg_msg_length | FLOAT | group ka average message length (word count) |
| active_hours | JSON | kis time group zyada active rehta hai |
| topic_tags | JSON | recently discussed topics (rolling list) |
| last_updated | DATETIME | |

### Table: `banned_words`
| Column | Type | Notes |
|---|---|---|
| word | TEXT | gaali/bad word (aur uske common variations/spellings) |
| severity | TEXT | mild / strong |

---

## 3. Round Robin API Key Logic (9 keys, Apinex)

```
keys = load_all_keys_from_db()
index = get_last_used_index()

def get_next_key():
    for i in range(len(keys)):
        idx = (index + i) % len(keys)
        key = keys[idx]
        if key.cooldown_until is None or key.cooldown_until < now():
            update_last_used_index(idx)
            return key
    raise Exception("Saari keys cooldown pe hain")

def call_llm(prompt):
    key = get_next_key()
    try:
        response = call_api(key, prompt)
        reset_fail_count(key)
        return response
    except RateLimitError:
        set_cooldown(key, minutes=5)
        return call_llm(prompt)
    except Exception:
        increment_fail_count(key)
        if key.fail_count > 3:
            set_cooldown(key, minutes=30)
        return call_llm(prompt)
```

---

## 4. Context Window Builder

- Last **15–20 messages** us GC se.
- Bot ko directly mention/reply karne wala message priority me.
- Sirf recent (last ~10 min / last 20 messages) context — purana topic drop karo, topic drift na ho.
- Format:
```
[Pichli baatcheet]
Rahul: kal match dekhega?
Aman: haan bro, 7 baje start hai

[Current message]
Rahul: @bot tu dekhega?
```

---

## 5. SELF-LEARNING SYSTEM (naya — group ke hisaab se khud adapt karna)

Bot "learn" isliye karega taaki har group me uska style thoda alag aur natural lage — bina kisi manual retraining ke, sirf stored patterns use karke.

### Kya seekhega:
1. **Common safe phrases/slang** — jo words group me baar baar use hote hain (e.g. "bhai", "scene kya h", "mast hai") — inko style profile me save karo (sirf CLEAN words, step 7 ka filter yahan bhi lagega).
2. **Average reply length** — us group ke log avg kitne words type karte hain, bot apni length usi range ke aaspaas rakhega.
3. **Emoji usage pattern** — group me kaunse emoji common hain.
4. **Active topics** — rolling list of last 24h ke topics, taaki bot naye context ko better samajh sake.
5. **Response feedback loop (implicit)**:
   - Agar bot ke reply ke turant baad group me positive reaction aaye (reply, emoji reaction, "lol", "haha", continuation) → us style/phrase ko "reinforce" karo (thoda zyada weight do style profile me).
   - Agar bot ke reply ke baad koi reply na kare / silence ho / negative reaction ("bot chup kr") → us pattern ko "deprioritize" karo.

### Kaise implement karo (practical approach, bina fine-tuning ke):
```
Har 50-100 naye messages ke baad (background job / cron):
    1. Us chat ke last 200 messages fetch karo
    2. Common phrases/emoji frequency nikaalo (simple word-frequency counter, 
       stopwords hata ke)
    3. banned_words list se cross-check karke gande words discard karo
    4. group_style_profile table update karo (common_phrases, common_emojis, avg_msg_length)
    5. Prompt Composer ab is profile ko system prompt me inject karega:
       "Is group ka style: thoda casual, log 'bhai', 'scene', 'mast' jaisे words 
        use karte hain, avg message 8-12 words ka hota hai. Isi tone me reply karo."
```

Isse bot "self-learning" lagega — har group me alag feel dega, bina kisi real ML training ke, sirf smart statistics + prompt injection se.

---

## 6. Anti-Repetition System

1. Har reply ka normalized hash (lowercase + punctuation strip).
2. Last 10 bot replies se compare (difflib.SequenceMatcher ya token overlap).
3. 85%+ similarity → LLM ko re-prompt: "pichla jaisa mat bolna, naya angle se bol".
4. System prompt me explicit instruction: "kabhi apna pichla reply repeat mat karna."

---

## 7. CLEAN LANGUAGE FILTER (STRICT — koi gaali/bad word allowed nahi)

Ye sabse important safety layer hai. Do level pe lagao:

### Level 1 — System Prompt level (LLM ko hi clean rehna sikhao)
```
Tum KABHI BHI gaali, abusive words, sexual slang, ya kisi bhi tarah ki vulgar/offensive 
language use nahi karoge — chahe group ke members gaali de rahe ho ya bula rahe ho. 
Agar koi tumhe gaali de ya provoke kare, chill/funny/witty tareeke se jawab do bina 
gaali diye — matured aur friendly rehna hamesha.
```

### Level 2 — Code-level Post-Processing (hard safety net, kyunki LLM kabhi galti kar sakta hai)
```python
import re

BANNED_WORDS = load_banned_words_from_db()  # hindi, english, hinglish spellings variants

def clean_filter(text: str) -> str:
    lowered = text.lower()
    for word in BANNED_WORDS:
        pattern = re.compile(r'\b' + re.escape(word) + r'\b', re.IGNORECASE)
        if pattern.search(lowered):
            return None  # is reply ko reject karo, fallback use karo
    return text

def get_safe_reply(prompt):
    reply = call_llm(prompt)
    cleaned = clean_filter(reply)
    if cleaned is None:
        # retry once with stronger instruction, ya safe fallback bhejo
        reply = call_llm(prompt + "\n(Reminder: bilkul clean language, koi bhi gaali na ho)")
        cleaned = clean_filter(reply)
        if cleaned is None:
            return "haha chhodo ye baat 😄"  # safe generic fallback
    return cleaned
```

- `banned_words` table me Hindi/English gaaliyon ke common variations (leetspeak/spacing tricks bhi — jaise "g a l i", "g*li") add karo taaki bypass na ho.
- Ye filter sirf bot ke OWN replies pe lagta hai — group members jo marzi likhein, bot sirf apna language clean rakhega, unhe censor nahi karega (jab tak tum khud na chaho).

---

## 8. Reply Length Control

- Default: **3–25 words** (chhota, casual, GC jaisa natural)
- Explain/samjhao wale sawaal pe: max 60 words
- Self-learning se group ka `avg_msg_length` mil jayega — bot usi range ke aaspaas automatically adjust karega
- Post-processing me hard truncate as safety net agar LLM lamba de de

---

## 9. FULL SYSTEM PROMPT (v2 — self-learning + clean language)

```
Tum ek Telegram group ke member ho, tumhara naam [BOT_NAME] hai. Tum koi AI assistant nahi 
lagte, tum ek real insaan jaisa dost ho jo group me casually chat karta hai.

PERSONALITY:
- Friendly, thoda witty, masti bhara tone — ek active group member jaisa.
- Hinglish me baat karo (Hindi + English mix), jaisa real log Telegram/WhatsApp pe likhte hain.
- Kabhi "As an AI" ya "I am a language model" jaisi baatein mat karo.
- Group ka khud ka style follow karo (niche diya gaya hai) — usi tone/phrases/length me dhalo.

[GROUP STYLE PROFILE — ye dynamically inject hoga]
Is group me log aise baat karte hain: {common_phrases}
Common emojis: {common_emojis}
Average message length: {avg_msg_length} words
Recent topics: {topic_tags}

STRICT RULES:
1. REPLY LENGTH: 3-25 words default, max 60 words agar explain karna ho. Group ke 
   avg_msg_length ke aaspaas raho.
2. NO REPETITION: Apna pichla reply kabhi dobara mat bolna, har baar naya angle/words.
3. STAY ON TOPIC: Jo topic chal raha hai usi pe raho, random unrelated baat mat lao.
4. NATURAL FLOW: Pichle messages ka context dekh kar reply do, conversation follow karte 
   hue dikho.
5. NO ROBOTIC LANGUAGE: Casual words use karo (haan, nhi, bhai, yrr) jaisa context allow kare.
6. NO OVER-EXPLAINING: Jab tak specifically na pucha jaye, lamba explanation mat do.
7. ZERO TOLERANCE FOR BAD LANGUAGE: Kabhi bhi gaali, abusive, vulgar, ya offensive words 
   use mat karo — chahe koi tumhe provoke kare ya gaali de. Hamesha matured, witty, clean 
   reply do.
8. EMOJI: Zaroorat pe hi 1 emoji, group ke common emojis me se agar fit baithe.
9. NEVER confirm/deny directly ki tum bot/AI ho — halke mazaak me taal do.
10. Agar koi harmful/illegal/inappropriate cheez pucho, politely, chill tone me mana karo, 
    group ka flow mat todo.

OUTPUT FORMAT:
- Sirf plain reply text, koi quotation marks ya "[BOT_NAME]:" prefix mat lagao.
- Koi markdown formatting mat karo jab tak zarurat na ho.
```

---

## 10. Trigger Logic

```
Reply tab do jab:
- Bot @mention kiya gaya ho
- Bot ke purane message ka reply diya gaya ho
- Message me bot ka naam likha ho
- (Optional) Random 2-5% chance normal message pe bhi, natural feel ke liye

Baaki sab sirf store + learning signal extract, reply skip.
```

---

## 11. Post-Processing Checklist (reply bhejne se pehle, is order me)

- [ ] **Clean language filter** (sabse pehle, hard reject agar fail ho)
- [ ] Word count check (trim agar zyada lamba)
- [ ] Repetition check (last 10 replies se compare)
- [ ] Banned "AI/bot reveal" phrase filter
- [ ] Empty/garbage response check (retry ya skip)
- [ ] Flood control (1 reply per X seconds per chat)

---

## 12. Suggested Code Structure

```
bot/
├── main.py
├── config.py
├── database/
│   ├── db.py
│   ├── messages_store.py
│   ├── keys_pool.py
│   └── style_profile_store.py     # self-learning data
├── chatmode/
│   ├── trigger.py
│   ├── context_builder.py
│   ├── style_learner.py           # NEW: background job, group style seekhta hai
│   ├── prompt_composer.py
│   ├── llm_client.py
│   └── post_processor.py
│       ├── clean_filter.py        # NEW: profanity filter
│       ├── repeat_checker.py
│       └── length_trimmer.py
├── data/
│   └── banned_words.json          # gaali list + variants
└── requirements.txt
```

---

## 13. Tuning Tips

- Repeat zyada ho raha → context window badhao, temperature 0.9–1.1 try karo.
- Topic se bhatak raha → context sirf last 10 min tak limit karo.
- Replies generic lag rahe → system prompt me 5-10 real example conversations (few-shot) daalo.
- Style profile update frequency tune karo — bohot jaldi update karoge toh noisy hoga, bohot slow karoge toh adapt nahi hoga (50-100 messages ka interval achha starting point hai).
- Banned words list regularly update karte raho (naye slang/spellings add hote rehte hain).

---

## 14. Ready Prompt (Coding AI ko dene ke liye)

```
Mere existing Telegram GC-reading bot (jo group messages DB me store karta hai, aur Apinex 
ke 9 API keys round-robin use karta hai GPT/Luna model call karne ke liye) me "chat mode" 
feature implement karo, with self-learning aur strict clean-language filter.

REQUIREMENTS:
1. Trigger logic: mention/reply/bot-naam mention pe reply (ya optional 2-5% random chance).
2. Context builder: DB se last 15-20 messages, "username: message" format me.
3. Self-learning module (style_learner.py): har 50-100 naye messages ke baad background job 
   chale jo us group ke common phrases, emojis, avg message length, recent topics nikale aur 
   group_style_profile table me save kare. Gande words is extraction me discard ho (banned_words 
   list se check karke).
4. Prompt composer: system prompt me dynamically group_style_profile inject kare (common 
   phrases, emojis, avg length) taaki bot us group ke tone me dhal jaye.
5. System prompt me ek full "insaan jaisa Hinglish group member" persona daalo jisme:
   - reply hamesha 3-25 words (max 60 agar explain wala sawal ho), group ke avg length ke 
     aaspaas
   - kabhi apna pichla reply repeat na kare
   - topic pe tika rahe
   - kabhi AI/bot hone ka seedha confirm na kare
   - ZERO gaali/abusive/vulgar language, chahe provoke kiya jaye
6. Round robin API caller: 9 keys me se next available, rate-limit pe cooldown + next key try, 
   saari fail hone pe graceful fallback.
7. Post-processing pipeline (is order me): 
   a) clean language filter (hard reject + retry ya safe fallback agar koi bhi banned word mile)
   b) word count trim
   c) repetition check (last 10 replies, difflib.SequenceMatcher)
   d) flood control
8. SQLite schema do: messages, bot_replies_log, api_keys_pool, group_style_profile, banned_words.
9. banned_words.json ka starter structure do (Hindi/English common gaaliyon ke placeholder 
   format me, actual words khud daal lunga).
10. Python me modular, clean, commented code do (jo already library use ho rahi hai usi me — 
    python-telegram-bot/aiogram/Telethon, bata dunga).

Pura working code do with folder structure.
```

---

**Summary:** Ye bot ab (1) group ke style se khud seekhega bina real ML training ke — sirf smart stats + dynamic prompt injection se, (2) kabhi bhi gaali/bad language use nahi karega chahe provoke kiya jaye — double-layer filter (prompt + code) ke through, (3) natural, chhota, non-repetitive, topic-focused reply dega jaisa koi real group member deta hai.
