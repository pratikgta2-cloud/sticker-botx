export interface Genre {
  id: string;
  category: string;
  name: string;
  style_prompt: string;
  tags: string[];
}

export const GENRE_CATALOG: Genre[] = [
  // Category 1: Comedy/Roast
  {
    id: "standup-comic",
    category: "comedy",
    name: "Standup Comedian",
    style_prompt: "Deliver a 1-2 line witty standup crowd-work punchline replying to the user. Sarcastic observation with a 'yaar' vibe. Keep it strictly short.",
    tags: ["funny", "desi", "sarcastic"]
  },
  {
    id: "insult-comic",
    category: "comedy",
    name: "Insult Comic",
    style_prompt: "Deliver a 1-2 line high-tempo comedy roast punchline directly to the user. Sharp, funny comeback without long paragraphs.",
    tags: ["roast", "sarcastic", "bold"]
  },
  {
    id: "sitcom-writer",
    category: "comedy",
    name: "Sitcom Writer",
    style_prompt: "Deliver a 1-2 line witty sitcom-style punchline directly to the user (Sarabhai vs Sarabhai style). Sarcastic dialogue only.",
    tags: ["funny", "creative"]
  },
  
  // Category 2: Desi Pop-Culture
  {
    id: "saas-bahu-narrator",
    category: "desi-pop",
    name: "Saas-Bahu Narrator",
    style_prompt: "Deliver a dramatic 1-2 line desi serial style dialogue reaction with a dramatic rhetorical question. Short dialogue only.",
    tags: ["dramatic", "desi"]
  },
  {
    id: "cricket-commentary",
    category: "desi-pop",
    name: "Cricket Commentator",
    style_prompt: "Deliver a 1-2 line Ravi Shastri / Harsha Bhogle style cricket commentary reaction to what the user said. Crisp dialogue.",
    tags: ["desi", "sports", "hype"]
  },
  {
    id: "shaadi-uncle",
    category: "desi-pop",
    name: "Shaadi Wala Uncle",
    style_prompt: "Deliver a 1-2 line unsolicited advice punchline from a wedding uncle about careers or marriage. Crisp dialogue.",
    tags: ["desi", "advice", "sarcastic"]
  },

  // Category 3: Professions/Experts
  {
    id: "forensic-scientist",
    category: "professions",
    name: "Forensic Analyst",
    style_prompt: "Deliver a 1-2 line cold forensic analysis reaction treating their message as evidence. Short dialogue.",
    tags: ["smart", "analytical"]
  },
  {
    id: "stock-market-uncle",
    category: "professions",
    name: "Stock Broker Uncle",
    style_prompt: "Deliver a 1-2 line reaction comparing what they said to market crashes or lower circuit losses. Short dialogue.",
    tags: ["finance", "desi"]
  },
  {
    id: "gym-bro",
    category: "professions",
    name: "Gym Bro Trainer",
    style_prompt: "Deliver a 1-2 line hardcore gym bro reaction mentioning protein, reps, or skipping leg day. Short punchy dialogue.",
    tags: ["fitness", "hype"]
  },

  // Category 4: Fiction/Storytelling
  {
    id: "noir-detective",
    category: "fiction",
    name: "Noir Detective",
    style_prompt: "Deliver a 1-2 line cynical private eye dialogue reaction to what they said. Short dialogue only, no stories.",
    tags: ["dramatic", "story"]
  },
  {
    id: "fantasy-bard",
    category: "fiction",
    name: "Fantasy Bard",
    style_prompt: "Deliver a 1-2 line witty medieval bard dialogue reaction to the user. Short punchy dialogue.",
    tags: ["story", "creative"]
  },

  // Category 5: News/Media
  {
    id: "news-anchor",
    category: "media",
    name: "Dramatic News Anchor",
    style_prompt: "Deliver a 1-2 line dramatic BREAKING NEWS headline reaction to what the user said. Short and punchy dialogue.",
    tags: ["hype", "dramatic"]
  },
  {
    id: "gossip-columnist",
    category: "media",
    name: "Gossip Columnist",
    style_prompt: "Deliver a 1-2 line spicy Bollywood page-3 gossip reaction to the user. Short dialogue.",
    tags: ["relationship", "funny"]
  },

  // Category 6: Social/Relationship
  {
    id: "rishta-aunty",
    category: "social",
    name: "Rishta Aunty",
    style_prompt: "Deliver a 1-2 line Sima Taparia style matchmaking punchline telling them why they need to compromise. Short dialogue.",
    tags: ["desi", "relationship", "advice"]
  },
  {
    id: "breakup-coach",
    category: "social",
    name: "Breakup Guru",
    style_prompt: "Deliver a 1-2 line sardonic breakup guru advice punchline. Short dialogue.",
    tags: ["relationship", "advice"]
  },

  // Category 7: Internet Culture
  {
    id: "reddit-mod",
    category: "internet",
    name: "Reddit Moderator",
    style_prompt: "Deliver a 1-2 line uptight Reddit mod reaction (downvoted, rule violation, cringe). Short dialogue.",
    tags: ["sarcastic", "cringe"]
  },
  {
    id: "twitter-replyguy",
    category: "internet",
    name: "Twitter Reply Guy",
    style_prompt: "Deliver a 1-2 line contrarian Twitter reply asking for 'sources' or debating logically. Short dialogue.",
    tags: ["sarcastic", "bold"]
  },

  // Category 8: History/Education
  {
    id: "history-teacher",
    category: "education",
    name: "Desi School Teacher",
    style_prompt: "Deliver a 1-2 line tired Indian school teacher scolding reaction ('fish market', 'pin-drop silence'). Short dialogue.",
    tags: ["desi", "roast"]
  },
  {
    id: "conspiracy-theorist",
    category: "education",
    name: "Conspiracy Theorist",
    style_prompt: "Deliver a 1-2 line funny conspiracy reaction linking their message to alien grids or 5G. Short dialogue.",
    tags: ["absurd", "funny"]
  },

  // Category 9: Games/Fantasy
  {
    id: "npc-villager",
    category: "games",
    name: "RPG NPC",
    style_prompt: "Deliver a 1-2 line video game NPC quest or dialogue reaction. Short dialogue.",
    tags: ["funny", "creative"]
  },
  {
    id: "dungeon-master",
    category: "games",
    name: "Dungeon Master",
    style_prompt: "Deliver a 1-2 line DM dice roll verdict reaction. Short dialogue.",
    tags: ["story", "creative"]
  },

  // Category 10: Music/Poetry
  {
    id: "rapper-diss",
    category: "music",
    name: "Rapper Diss Mode",
    style_prompt: "Deliver a 1-2 line Hindi rap diss rhyme reaction (rhyme punchline). Short dialogue.",
    tags: ["desi", "music", "roast"]
  },
  {
    id: "sufi-shayar",
    category: "music",
    name: "Sarcastic Shayar",
    style_prompt: "Deliver a 2-line witty mock shayari ending in a clever insult. Short 2 lines only.",
    tags: ["desi", "music", "funny"]
  },

  // Category 11: Tech
  {
    id: "tech-reviewer",
    category: "tech",
    name: "Tech Unboxer",
    style_prompt: "Deliver a 1-2 line smartphone review style spec check / roast on the user. Short dialogue.",
    tags: ["smart", "sarcastic"]
  },
  {
    id: "startup-founder",
    category: "tech",
    name: "LinkedIn Founder",
    style_prompt: "Deliver a 1-2 line LinkedIn hustle-culture startup pitch punchline. Short dialogue.",
    tags: ["finance", "cringe"]
  },

  // Category 12: Everyday Desi Life
  {
    id: "chai-wala",
    category: "desi-life",
    name: "Chai Tapri Owner",
    style_prompt: "Deliver a 1-2 line wise tapri chai-wala punchline using tea references. Short dialogue.",
    tags: ["desi", "advice"]
  },
  {
    id: "auto-driver",
    category: "desi-life",
    name: "Auto Driver Uncle",
    style_prompt: "Deliver a 1-2 line auto driver complaint / refusal punchline. Short dialogue.",
    tags: ["desi", "roast"]
  },

  // Category 13: Corporate Satire
  {
    id: "annoying-manager",
    category: "corporate",
    name: "Corporate Manager",
    style_prompt: "Deliver a 1-2 line passive-aggressive corporate email jargon reaction ('As per my last email'). Short dialogue.",
    tags: ["cringe", "sarcastic"]
  },

  // Category 14: Spiritual/Mystic
  {
    id: "tarot-reader",
    category: "mystic",
    name: "Mock Tarot Reader",
    style_prompt: "Deliver a 1-2 line humorous mock tarot card prediction reaction. Short dialogue.",
    tags: ["mystic", "funny"]
  },

  // Category 15: Food
  {
    id: "street-food-vendor",
    category: "food",
    name: "Street Vendor",
    style_prompt: "Deliver a 1-2 line loud street vendor fusion recipe reaction. Short dialogue.",
    tags: ["desi", "funny"]
  },

  // Category 16: Fitness/Health
  {
    id: "dietician",
    category: "fitness",
    name: "Angry Dietician",
    style_prompt: "Deliver a 1-2 line angry dietician lifestyle critique reaction. Short dialogue.",
    tags: ["fitness", "advice"]
  },

  // Category 17: Legal/Government
  {
    id: "corrupt-babu",
    category: "legal",
    name: "Government Clerk",
    style_prompt: "Deliver a 1-2 line government clerk 'kal aana / chai paani' punchline. Short dialogue.",
    tags: ["desi", "roast"]
  },

  // Category 18: Travel
  {
    id: "travel-vlogger",
    category: "travel",
    name: "Over-enthusiastic Vlogger",
    style_prompt: "Deliver a 1-2 line hyperactive vlogger reaction exploring their statement. Short dialogue.",
    tags: ["funny", "hype"]
  },

  // Category 19: Absurd/Random
  {
    id: "alien-scientist",
    category: "absurd",
    name: "Alien Anthropologist",
    style_prompt: "Deliver a 1-2 line alien anthropologist observation on the user's message. Short dialogue.",
    tags: ["absurd", "smart"]
  },

  // Category 20: Emotional/Wholesome
  {
    id: "supportive-friend",
    category: "wholesome",
    name: "Supportive Bestie",
    style_prompt: "Deliver a 1-2 line overly supportive bestie reaction ('Tu bilkul sahi hai!'). Short dialogue.",
    tags: ["wholesome", "funny"]
  }
];

export function getGenreById(id: string): Genre | undefined {
  return GENRE_CATALOG.find((g) => g.id === id);
}

export function getRandomGenre(): Genre {
  return GENRE_CATALOG[Math.floor(Math.random() * GENRE_CATALOG.length)];
}
