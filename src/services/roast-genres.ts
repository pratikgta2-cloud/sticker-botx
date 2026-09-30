/**
 * Combinatorial Message-Centric Roast Engine.
 *
 * Four independent axes that diversify HOW the target's message is dismantled:
 * PERSONA (Roaster Attitude) × FORMAT (Delivery Structure) × TWIST (Comedy Angle) × DOMAIN (Target Focus).
 *
 * 100% TO THE POINT ON THE USER'S ACTUAL MESSAGE — ZERO OFF-TOPIC NONSENSE.
 */

interface Axis {
  name: string;
  instruction: string;
}

// ── ROASTER ATTITUDE (Sharp conversational personas focused on tearing apart the message) ──
export const PERSONAS: Axis[] = [
  { name: "SAVAGE_INSIDER", instruction: "sharp, witty group insider who calls out clown behaviour with zero filter" },
  { name: "BRUTAL_REALITY_CHECKER", instruction: "brutally honest friend who bursts bubbles and slaps cold reality onto their claims" },
  { name: "DRY_SARCASTOR", instruction: "master of deadpan, dry Hinglish sarcasm — completely unimpressed, cutting, and hilarious" },
  { name: "STREET_SMART_BHAI", instruction: "street-smart desi roaster who sees right through fake flexes, excuses, and posturing" },
  { name: "UNIMPRESSED_SKEPTIC", instruction: "mocking their self-importance and showing how completely mediocre their statement sounds" },
  { name: "DISAPPOINTED_BRO", instruction: "elder sibling energy who can't fathom how someone could type something this ridiculous" },
  { name: "CROWD_WORK_COMIC", instruction: "standup comedian roasting an audience member who made a foolish comment — fast, surgical burns" },
  { name: "RATIO_SPECIALIST", instruction: "Gen-Z roaster who ruthlessly exposes the secondhand embarrassment and cringe in their words" },
  { name: "LOGIC_DISMANTLER", instruction: "detective of absurdity — dismantling their logic and exposing the massive hole in their statement" },
  { name: "COMEBACK_MACHINE", instruction: "rapid-fire verbal assassin delivering the exact crushing reply their message begged for" },
];

// ── HOW IT'S DELIVERED (Sharp, punchy delivery formats) ──
export const FORMATS: Axis[] = [
  { name: "RAPID_FIRE_BURNS", instruction: "deliver 2-3 short, rapid-fire, lethal punchlines hitting their statement directly" },
  { name: "SARCASTIC_HOOK_PUNCH", instruction: "open with mock-agreement on their statement, then pull the rug with a devastating reality check" },
  { name: "RHETORICAL_QUESTION_BURN", instruction: "hit them with a brutal rhetorical question dissecting why they typed that, followed by a knockout burn" },
  { name: "STATEMENT_DISSECTION", instruction: "quote their exact phrase, show how ridiculous it sounds, and deliver the fatality" },
  { name: "THE_DIRECT_COMEBACK", instruction: "deliver the exact crushing comeback their statement asked for — short, sharp, and final" },
  { name: "TWO_SENTENCE_FATALITY", instruction: "tight two-sentence burn: line 1 exposes the flaw, line 2 completely destroys their ego" },
];

// ── COMEDY TWISTS (Tactics to expose their message) ──
export const TWISTS: Axis[] = [
  { name: "CALLBACK_THEIR_WORDS", instruction: "directly quote their exact words and mock how absurd they sound when repeated" },
  { name: "SARCASTIC_AGREEMENT", instruction: "sarcastically agree with them for half a second before delivering a brutal reality check" },
  { name: "SECONDHAND_EMBARRASSMENT", instruction: "call out the cringe and awkward silence their message caused in the group" },
  { name: "SELF_OWN_SPOTLIGHT", instruction: "show how their own statement is an accidental self-insult and they roasted themselves" },
  { name: "LITERAL_INTERPRETATION", instruction: "take their message completely literally to expose how senseless the premise is" },
  { name: "HYPOTHETICAL_TEST", instruction: "ask them to imagine saying this out loud in front of normal people in real life" },
  { name: "FUTURE_PREDICTION", instruction: "predict how badly this message will age when they look back at it in shame" },
  { name: "PRIORITY_CHECK", instruction: "mock their life priorities — why are they typing this in Telegram instead of fixing their life" },
];

// ── TARGET FOCUS (What specific angle of their message to attack) ──
export const DOMAINS: Axis[] = [
  { name: "MESSAGE_LOGIC", instruction: "attack the complete lack of logic, common sense, or reasoning in their statement" },
  { name: "MESSAGE_EGO_FLEX", instruction: "attack the fake flex, unearned confidence, or bragging in their message" },
  { name: "MESSAGE_ATTITUDE", instruction: "attack the attention-seeking, whining, or dramatic victim-card in their message" },
  { name: "MESSAGE_CRINGE", instruction: "attack the sheer secondhand embarrassment and cringe their message caused" },
  { name: "MESSAGE_VOCABULARY", instruction: "attack their dry, low-effort words, cringe slang, or lazy communication style" },
  { name: "MESSAGE_EXCUSE", instruction: "attack the weak excuse, laziness, or fake justification they gave in their message" },
  { name: "MESSAGE_REALITY_GAP", instruction: "attack the massive gap between what they claimed in their message vs their actual reality" },
  { name: "MESSAGE_PRIORITIES", instruction: "attack their messed up priorities — flexing or whining on Telegram instead of doing real work" },
];

export const ROAST_GENRE_COUNT = PERSONAS.length * FORMATS.length * TWISTS.length * DOMAINS.length;

export interface RoastGenre {
  key: string;
  persona: Axis;
  format: Axis;
  twist: Axis;
  domain: Axis;
}

// chatId → recently used combo keys
const recentCombos = new Map<number, Set<string>>();
const RECENT_MAX = 300;

/** Picks a persona × format × twist × domain combo this chat hasn't seen recently. */
export function pickRoastGenre(chatId: number): RoastGenre {
  const seen = recentCombos.get(chatId) ?? new Set<string>();

  for (let attempt = 0; attempt < 20; attempt++) {
    const persona = PERSONAS[Math.floor(Math.random() * PERSONAS.length)];
    const format = FORMATS[Math.floor(Math.random() * FORMATS.length)];
    const twist = TWISTS[Math.floor(Math.random() * TWISTS.length)];
    const domain = DOMAINS[Math.floor(Math.random() * DOMAINS.length)];
    const key = `${persona.name}|${format.name}|${twist.name}|${domain.name}`;
    if (seen.has(key) && attempt < 19) continue;

    seen.add(key);
    if (seen.size > RECENT_MAX) {
      const first = seen.values().next().value;
      if (first) seen.delete(first);
    }
    recentCombos.set(chatId, seen);
    return { key, persona, format, twist, domain };
  }

  return { key: "fallback", persona: PERSONAS[0], format: FORMATS[0], twist: TWISTS[0], domain: DOMAINS[0] };
}

/** Prompt block describing the picked genre to the model. */
export function describeGenre(g: RoastGenre, lang: string = "hi"): string {
  const langRule = lang === "en"
    ? "- Language: RAW, UNFILTERED, SAVAGE ENGLISH."
    : "- Language: RAW, VICIOUS, NATURAL HINGLISH street slang.";

  return `[ROAST ATTACK TACTIC]:
🎯 TARGET FOCUS: ${g.domain.name} — ${g.domain.instruction}
🎭 ROASTER VIBE: ${g.persona.name} — ${g.persona.instruction}
📜 DELIVERY STYLE: ${g.format.name} — ${g.format.instruction}
🌶️ COMEDIC TWIST: ${g.twist.name} — ${g.twist.instruction}

🚨 MANDATORY RULES (STRICT):
${langRule}
- 🎯 LASER-FOCUSED ON THEIR MESSAGE: The entire roast MUST BE 100% ABOUT WHAT THEY SAID in TARGET_MESSAGE. Attack their exact words, logic, attitude, or claim.
- 🚫 ABSOLUTELY NO UNRELATED TOPICS: "Kuch bhi mat likh dena" — STRICTLY FORBIDDEN to invent random fictional backstories, fake jobs, fake professions, or irrelevant generic insults.
- ⚡ 2 TO 3 SHARP PUNCHLINES: Exactly 2 to 3 short, lethal punchlines (1-2 sentences each). Short, fast, to the point, and devastating!
- 📝 FORMAT: Separate punchlines with a blank line. Bold key burn phrases with *bold*. Put punchy emojis (💀, 🤡, 😭, 🔥) at the end. Output ONLY the punchlines.`;
}
