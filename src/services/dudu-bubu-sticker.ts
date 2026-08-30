import fs from "fs";
import { join } from "path";

interface StickerItem {
  file_id: string;
  emoji: string;
}

interface StickerDB {
  dudu: StickerItem[];
  bubu: StickerItem[];
}

const cachePath = join(process.cwd(), "src/assets/dudu-bubu-cache.json");
let db: StickerDB = { dudu: [], bubu: [] };

try {
  db = JSON.parse(fs.readFileSync(cachePath, "utf-8"));
} catch (err: any) {
  console.error("[DuduBubuService] Failed to load sticker cache:", err.message);
}

export function addStickerToCache(type: "dudu" | "bubu", file_id: string, emoji: string) {
  if (type === "dudu") {
    db.dudu.push({ file_id, emoji });
  } else if (type === "bubu") {
    db.bubu.push({ file_id, emoji });
  } else {
    throw new Error("Invalid type");
  }
  fs.writeFileSync(cachePath, JSON.stringify(db, null, 2), "utf-8");
}

export function getDubuSticker(query: string): string {
  const text = query.trim();
  const list = [...db.dudu, ...db.bubu];

  if (list.length === 0) {
    throw new Error("DUDU_BUBU_CACHE_EMPTY");
  }

  // 1. Direct Emoji Match (e.g. /dubu 😡)
  const directMatched = list.filter((item) => text.includes(item.emoji));
  if (directMatched.length > 0) {
    return directMatched[Math.floor(Math.random() * directMatched.length)].file_id;
  }

  // 2. Keyword-based Emoji Match
  let targetEmojis: string[] = [];

  if (/\b(sleep|sleepy|night|yawn|bed|lazy|tired|soja|sona|nind|neend|goodnight|sone|thak|thaka|bore|boring)\b/i.test(text)) {
    targetEmojis = ["😴", "🥱", "💤", "😌", "😪"];
  } else if (/\b(love|kiss|hug|heart|miss|cute|baby|sweet|darling|pyaar|pyar|ishq|mohabbat|chumma|muah|gale|lag|jaan|babu|shona|cutie|mela|mera|romance)\b/i.test(text)) {
    targetEmojis = ["😍", "🥰", "😘", "❤️", "💕", "💟", "🤗", "😚"];
  } else if (/\b(angry|fight|mad|slap|hit|punch|hate|irritate|gussa|maar|peet|ladai|nafrat|gali|kutta|kamine|bakwas|gusse|chup|bhadak)\b/i.test(text)) {
    targetEmojis = ["😡", "😤", "👿", "👊", "😠", "🤬", "😒", "😑", "😐"];
  } else if (/\b(eat|hungry|yummy|food|pizza|cake|burger|delicious|tea|coffee|drink|bhook|bhookh|bhuk|khana|khao|kha|pani|paani|chai|nashta|party|treat|chicken|beer|daaru|daru)\b/i.test(text)) {
    targetEmojis = ["🤤", "😋", "🍔", "🍕", "🥤", "🍵", "🍫", "🍩", "🍹", "🍗", "🍽", "🍜", "🍺", "🍦", "🥢", "🍳", "🥠", "🥧"];
  } else if (/\b(happy|joy|dance|laugh|excited|smile|fun|party|celebrate|khush|maza|maze|nacho|has|hasi|haha|hehe|lmao|lol|rofl|wow|badiya|mast|yay)\b/i.test(text)) {
    targetEmojis = ["🥳", "💃", "🕺", "🎉", "😝", "😀", "😂", "😆", "😄", "😁", "🤣", "🤭", "😃", "😊", "☺️"];
  } else if (/\b(sad|cry|crying|hurt|pain|sorry|alone|depress|tear|rona|ro|dukhi|dukh|dard|akela|akele|maaf|galti|sad|udas|udaas|rona)\b/i.test(text)) {
    targetEmojis = ["😭", "😢", "😥", "💔", "😔", "🥺", "😟", "🙁"];
  } else if (/\b(shock|surprise|what|omg|wow|surprised|kya|kaise|hain|haw|haye|oops|baap|arre|are|shocked|hairan|shocking)\b/i.test(text)) {
    targetEmojis = ["😱", "😲", "😳", "🤔", "😦", "😧", "😯"];
  } else if (/\b(study|read|book|exam|test|padhai|padh|padho|kitab|school|college|class|homework|assignment)\b/i.test(text)) {
    targetEmojis = ["🤓", "📚", "📖", "💻", "💼", "✍️", "🎓"];
  } else if (/\b(hi|hello|hey|namaste|morning|gm|good morning|hiii|heyy|welcome|aao|helloo)\b/i.test(text)) {
    targetEmojis = ["👋", "😊", "😇", "🌻", "☀️", "😃"];
  } else if (/\b(bye|tata|cya|see ya|goodbye|bhag|nikal|jao|jaa|alvida)\b/i.test(text)) {
    targetEmojis = ["👋", "🏃", "🚶", "🚪"];
  } else if (/\b(please|pls|plz|request|maang|dedo|de|kripya|helpless|pleasee)\b/i.test(text)) {
    targetEmojis = ["🥺", "🙏", "😔"];
  } else if (/\b(cool|swag|attitude|style|boss|sigma|chad|hero|mast|jhakas|smart)\b/i.test(text)) {
    targetEmojis = ["😎", "😏", "🔥", "💯", "🤙"];
  } else if (/\b(sick|ill|fever|cold|doctor|medicine|bimar|beemar|bukhar|khasi|tabiyat|sardi|kharab)\b/i.test(text)) {
    targetEmojis = ["🤒", "🤧", "🤕", "😷", "💊", "🏥"];
  } else if (/\b(work|busy|office|laptop|kam|kaam|meeting|busy|phone|call)\b/i.test(text)) {
    targetEmojis = ["💻", "💼", "🔨", "⏳", "😵", "📱"];
  } else if (/\b(bath|shower|wash|clean|naha|nahana|pani|sabun|saaf)\b/i.test(text)) {
    targetEmojis = ["🛁", "🚿", "🧼", "🧽", "💧", "🧹"];
  } else if (/\b(travel|trip|drive|car|bike|go|safar|ghoom|ghumna|drive|taxi|cab)\b/i.test(text)) {
    targetEmojis = ["🚗", "🚲", "✈️", "🚀", "🚆", "🚖"];
  } else if (/\b(animal|bear|panda|monkey|penguin|kutta|billi|janwar)\b/i.test(text)) {
    targetEmojis = ["🐼", "🐻", "🐵", "🐧"];
  }

  const keywordMatched = list.filter((item) => targetEmojis.includes(item.emoji));
  if (keywordMatched.length > 0) {
    return keywordMatched[Math.floor(Math.random() * keywordMatched.length)].file_id;
  }

  // 3. Fallback: completely random sticker from the list
  return list[Math.floor(Math.random() * list.length)].file_id;
}
