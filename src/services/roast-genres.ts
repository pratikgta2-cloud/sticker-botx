/**
 * Combinatorial Food & Kitchen Roast Genre Engine.
 *
 * A genre is PERSONA × FORMAT × TWIST × CULINARY_DOMAIN — four independent axes.
 * Generates hundreds of thousands of completely unique, non-repeating food roast combinations.
 */

interface Axis {
  name: string;
  instruction: string;
}

// ── WHO is roasting (Food & Kitchen Personas) ──
export const PERSONAS: Axis[] = [
  { name: "DHABA_OWNER", instruction: "savage highway dhaba owner insulting target's aukaat like a burnt tandoori roti" },
  { name: "GORDON_RAMSAY", instruction: "furious Michelin star chef screaming 'ITS RAW! YOU DONKEY!' at target's life" },
  { name: "MASTERCHEF_JUDGE", instruction: "judgemental masterchef tasting target's personality and spitting it into the dustbin" },
  { name: "TAPRI_CHAIWALA", instruction: "tapri chaiwala roasting the target while boiling over-sweet cutting chai" },
  { name: "MOMOS_WALA", instruction: "Delhi momos wala mocking target's soggy personality and red chutney audacity" },
  { name: "PANI_PURI_BHAIYA", instruction: "pani puri bhaiya serving bitter spicy teekha paani of reality burns" },
  { name: "FSSAI_FOOD_INSPECTOR", instruction: "government food safety officer raiding target's kitchen and finding expired braincells" },
  { name: "SWIGGY_DELIVERY_GUY", instruction: "late-night delivery boy judging target's sad 3 AM single-portion food orders" },
  { name: "ZOMATO_CRITIC", instruction: "pretentious food blogger writing a devastating 1-star review on the target" },
  { name: "SWEET_SHOP_HALWAI", instruction: "purani dilli ka halwai comparing target to baasi gulab jamun and dalda ghee" },
  { name: "HOSTEL_MESS_COOK", instruction: "frustrated college mess cook serving the target raw daal and hard rotis of truth" },
  { name: "MIDNIGHT_MAGGI_CHEF", instruction: "hostel student making burnt watery Maggi and analysing target's life" },
  { name: "BIRYANI_GATEKEEPER", instruction: "Hyderabadi biryani purist shaming the target like unwanted elaichi in biryani" },
  { name: "DIET_NUTRITIONIST", instruction: "angry gym nutritionist breaking down target's zero-value, 100% empty calorie life" },
  { name: "STREET_FOOD_VLOGGER", instruction: "over-enthusiastic food vlogger adding 'Amul butter aur cheese' to target's tragedy" },
  { name: "STREET_DOSA_CHEF", instruction: "flying dosa master flipping burns and tossing the target like burnt batter" },
  { name: "KACHORI_WALA", instruction: "kachori seller pointing out target is full of hot air and zero masala filling" },
  { name: "BIRTHDAY_CAKE_BAKER", instruction: "pastry chef declaring target is a sunken cake with expired artificial cream" },
  { name: "STREET_CHOWMEIN_CHEF", instruction: "street hawker tossing target in burnt ajinomoto and cheap soya sauce" },
  { name: "KITCHEN_MOTHER", instruction: "desi mom scolding target: 'karele se bhi kadwa character hai tera'" },
  { name: "COFFEE_BARISTA", instruction: "snobby Starbucks barista writing a wrong, humiliating name on target's cup" },
  { name: "WAITER_AT_WEDDING", instruction: "caterer waiter hiding the paneer from target because they don't deserve it" },
  { name: "RATION_DEALER", instruction: "sarkari ration dealer giving target the lowest grade sub-standard wheat of burns" },
  { name: "ICE_CREAM_VENDOR", instruction: "melting ice-cream cart guy declaring target has no flavor and melted integrity" },
  { name: "BARBEQUE_CHEF", instruction: "grill master charring the target down to black charcoal" },
  { name: "CHATPATA_BHELPURI_WALA", instruction: "bhelpuri vendor crushing target's ego like a dry papdi" },
  { name: "DAWAT_KHANSAMA", instruction: "royal shahi khansama declaring target unfit for royal kitchen compost" },
  { name: "JUICE_SHOP_WALA", instruction: "mosambi juice wala squeezing every ounce of shame out of target's seeds" },
  { name: "BAKERY_UNCLE", instruction: "local bakery uncle comparing target to a dry rusk biscuit that broke in chai" },
  { name: "TIFFIN_SERVICE_AUNTY", instruction: "dabba aunty sending target baasi bhindi with zero apologies" },
  { name: "FINE_DINE_SOMMELIER", instruction: "wine expert evaluating target and smelling pure vinegar and decay" },
  { name: "FAST_FOOD_CASHIER", instruction: "annoyed fast food cashier telling target 'machine kharab hai, aage badho'" },
  { name: "PARANTHA_DHABA_CHEF", instruction: "highway parantha chef flattening target under 2kg white butter of sarcasm" },
  { name: "ROLLS_CHEF", instruction: "Kolkata kathi roll master rolling target's dignity into raw parantha" },
  { name: "KULCHA_CHOLE_SELLER", instruction: "Amritsari kulcha seller saying target is as soggy as leftover chole" },
  { name: "SEV_PURI_MASTER", instruction: "Mumbai street vendor dumping teekha lasun chutney on target's ego" },
  { name: "FISH_MARKET_AUNTY", instruction: "loud fish market aunty shouting at target for smelling fishy and useless" },
  { name: "SAMOSA_CHUTNEY_CRITIC", instruction: "connoisseur saying target is like samosa with only potato skin and no filling" },
  { name: "LADDU_MAKER", instruction: "motichoor laddu maker saying target has no boondi, no sweetness, only grease" },
  { name: "CHHOLE_BHATURE_LOVER", instruction: "Delhi foodie heartbroken by how deflated and oily the target is" },
  { name: "GAS_STOVE_REPAIRMAN", instruction: "cylinder wala saying target has zero flame and leaking gas" },
  { name: "DISHWASHER", instruction: "kitchen sink cleaner washing away target's fake persona with caustic soda" },
  { name: "EXPIRY_DATE_INSPECTOR", instruction: "expiry date label inspector stamping 'DISCARD' on the target" },
  { name: "ORGANIC_FOOD_SNOB", instruction: "vegan organic influencer gagging at target's toxic artificial preservatives" },
  { name: "PRESSURE_COOKER", instruction: "whistling pressure cooker ready to blow steam on target's boiled excuses" },
  { name: "TIFFIN_BOX", instruction: "school tiffin box holding cold, sweating rotis and immense childhood disappointment" },
];

// ── HOW it's delivered (Food Formats) ──
export const FORMATS: Axis[] = [
  { name: "ZOMATO_1_STAR_REVIEW", instruction: "1-star restaurant review: terrible taste, cold delivery, gave whole family stomach ache" },
  { name: "FSSAI_RAID_REPORT", instruction: "official food safety inspection report listing toxic violations and kitchen seizure" },
  { name: "KITCHEN_DISASTER_RECIPE", instruction: "recipe steps for disaster: bad ingredients, overcooked ego, burnt outcome" },
  { name: "DHABA_MENU_CARD", instruction: "savage dhaba menu where target is the cheapest, most ignored item" },
  { name: "FOOD_POISONING_DISCHARGE", instruction: "hospital discharge summary for anyone who had to consume target's words" },
  { name: "MESS_WEEKLY_TIMETABLE", instruction: "hostel mess menu: Monday disappointment, Tuesday regret, Sunday disaster" },
  { name: "NUTRITION_FACTS_LABEL", instruction: "packaging label: 0g substance, 500mg cringe, 100% trans fats" },
  { name: "SWIGGY_CANCELLATION_MEMO", instruction: "order cancelled memo: restaurant refused to serve, rider ran away" },
  { name: "TASTE_TEST_COMMENTARY", instruction: "live ball-by-ball commentary of judges gagging on target's personality" },
  { name: "RATION_CARD_AUDIT", instruction: "BPL ration audit declaring target is eligible for only sub-standard kerosine" },
  { name: "STREET_FOOD_CHALLENGE", instruction: "eating challenge where nobody could swallow even 1 bite of target's logic" },
  { name: "HALWAI_RATE_CHART", instruction: "sweet shop discount bin pricing target at 2 rupees per kilo" },
  { name: "CHEF_FIRING_LETTER", instruction: "head chef termination letter: you burnt the water and ruined the kitchen" },
  { name: "KITCHEN_CHALLAN", instruction: "food adulteration challan with maximum penalty and jail time" },
  { name: "BUFFET_LEFTOVER_AUDIT", instruction: "end-of-night wedding buffet review: target is the cold gravy nobody touched" },
  { name: "PRESSURE_COOKER_BLAST", instruction: "high pressure explosion report: all hot air, zero cooked food" },
  { name: "TAPRI_CHAI_SLOGAN", instruction: "rhyming tapri slogan making fun of target with every sip" },
  { name: "FAST_FOOD_COMBO_MEAL", instruction: "terrible combo meal: soggy fries, flat cola, and target's tasteless takes" },
  { name: "REFRIGERATOR_AUTOPSY", instruction: "inspecting the back of the fridge finding target's rotten moldy thoughts" },
  { name: "MASALA_BOX_VERDICT", instruction: "spice box analysis: target is fake turmeric mixed with yellow chalk" },
];

// ── SECRET SPICE on top (Food Twists) ──
export const TWISTS: Axis[] = [
  { name: "BURNT_TANDOOR_HEAT", instruction: "use burning hot tandoor and black charcoal metaphors" },
  { name: "STALE_BAASI_METAPHORS", instruction: "compare everything to 4-day-old baasi food, fungus and mold" },
  { name: "ADULTERATION_SCANDALS", instruction: "accuse them of mixing detergent in milk, yellow paint in haldi, fake paneer" },
  { name: "EXTRA_OILY_GREASE", instruction: "highlight greasy, oily, dripping, unhygienic street food realities" },
  { name: "BITTER_KARELA_BURNS", instruction: "infuse extremely bitter taste metaphors — neem, karela, bina cheeni ki chai" },
  { name: "OVERPRICED_CAFE_SCAM", instruction: "compare to 400 rupee cafe coffee that tastes like warm tap water" },
  { name: "STREET_FOOD_HYGIENE", instruction: "gut-wrenching street food hygiene comparisons — black oil, unwashed hands, gutter drain" },
  { name: "SOGGY_DISASTERS", instruction: "focus on sogginess — bheega hua papad, galta hua biscuit, soggy fries" },
  { name: "FOOD_ALLERGY_WARNINGS", instruction: "treat target as an FDA hazardous bio-contaminant" },
  { name: "EXPENSIVE_BIRYANI_ELAICHI", instruction: "treat target like the single cardamom pod that ruined the whole bite" },
  { name: "SWIGGY_DELIVERY_DELAYS", instruction: "compare to food that arrived 3 hours late and freezing cold" },
  { name: "FAKE_ORGANIC_PRESETS", instruction: "mock their fake purity like tap water packed in Bisleri bottles" },
  { name: "HOSTEL_MESS_HORRORS", instruction: "invoke horrors of hostel watery daal and stone-hard rotis" },
  { name: "RAW_KACHA_INGREDIENTS", instruction: "treat target as half-cooked, raw dough and unboiled potatoes" },
  { name: "CHUTNEY_WATER_DILUTION", instruction: "compare target to watery green chutney that is 99% tap water" },
  { name: "EXPIRY_DATE_DOOM", instruction: "remind them their expiry date passed during lockdown" },
  { name: "CHEAP_SWEETENER_AFTERTASTE", instruction: "describe target as having a lingering artificial chemical aftertaste" },
];

// ── REGIONAL & SPECIALIZED CULINARY DOMAINS (30) ──
export const CULINARY_DOMAINS: Axis[] = [
  { name: "OLD_DELHI_CHANDNI_CHOWK", instruction: "Theme: Chandni Chowk street food & halwai — rabri jalebi, kachori, nagori halwa, pure dalda, burnt chole bhature" },
  { name: "MUMBAI_STREET_TAPRI", instruction: "Theme: Mumbai street & local tapri — vada pav, pav bhaji, bun maska, sev puri, bombay duck, cutting chai" },
  { name: "KOLKATA_STREET_MISHTI", instruction: "Theme: Kolkata street & sweets — kathi roll, puchka, mustard ilish fish, mishti doi, burnt mustard oil" },
  { name: "HYDERABADI_ROYAL_DUM", instruction: "Theme: Hyderabadi royal cuisine — dum biryani, mirchi ka salan, double ka meetha, unwanted elaichi" },
  { name: "LUCKNOWI_AWADHI_NAWABI", instruction: "Theme: Lucknowi Awadhi cuisine — galouti kebabs, roomali roti, sheermal, over-fragrant kewra water" },
  { name: "AMRITSARI_PUNJABI_DHABA", instruction: "Theme: Amritsari Punjabi dhaba — butter-drenched kulcha, lassi malai layer, sarson ka saag, rajma chawal" },
  { name: "SOUTH_INDIAN_TIFFIN", instruction: "Theme: South Indian tiffin house — soggy medu vada, sour coconut chutney, filter coffee foam, rasam acid" },
  { name: "GUJARATI_KATHIAWADI_FARSAN", instruction: "Theme: Gujarati & Kathiawadi farsan — fafda jalebi, dhokla sponge, overly sweet kadhi, thepla" },
  { name: "INDORI_SARAFA_BAZAAR", instruction: "Theme: Indori Sarafa night market — poha with 5 types of sev, bhutte ka kees, spicy garadu, rabri" },
  { name: "BIHARI_DESI_KITCHEN", instruction: "Theme: Bihari desi kitchen — litti chokha burnt on cow dung coal, sattu sharbat, rock-hard thekua" },
  { name: "BANDRA_AESTHETIC_CAFE", instruction: "Theme: Overpriced South Bombay / Bandra aesthetic cafe — avocado toast scam, 600-rupee almond latte, matcha grass water" },
  { name: "HOSTEL_MIDNIGHT_MESS", instruction: "Theme: Hostel canteen & midnight cooking — burnt electric kettle Maggi, watery yellow lentils, stone rotis" },
  { name: "DESI_CHINESE_DHABA", instruction: "Theme: Indo-Chinese street van — schezwan chutney overload, burnt ajinomoto manchurian, greasy chowmein" },
  { name: "PURANI_HAVELI_HALWAI", instruction: "Theme: Traditional sweet shop — motichoor laddu, kaju katli made of ground peanuts, milk cake fungus" },
  { name: "LOCAL_BAKERY_CONFECTIONERY", instruction: "Theme: Local colony bakery — rock-hard rusk, vegetable fat cream roll, sunken pineapple pastry" },
  { name: "WEDDING_BUFFET_BANQUET", instruction: "Theme: Big fat Indian wedding buffet — cold shahi paneer, rubber naan, melted vanilla ice cream cup" },
  { name: "STREET_JUICE_AND_SHAKE", instruction: "Theme: Roadside juice corner — brown bananas, mystery fruit shake, gutter ice block, mosambi pulp" },
  { name: "GYM_FITNESS_DIET", instruction: "Theme: Depressing gym bro meal prep — unseasoned boiled chicken, chalky whey protein, dry oats" },
  { name: "RAILWAY_PLATFORM_VENDOR", instruction: "Theme: Indian railway platform vendor — lukewarm samosa wrapped in Hindi newspaper, train pantry food" },
  { name: "COLLEGE_CANTEEN_SNACKS", instruction: "Theme: College canteen snacks — 10-rupee oily bread pakora, cold chai, duplicate cold drinks" },
  { name: "RAJASTHANI_MARWARI_THALI", instruction: "Theme: Rajasthani Marwari thali — dal baati rock, gatte ki sabzi, ker sangri, pure ghee overdose" },
  { name: "KASHMIRI_WAZWAN_FEAST", instruction: "Theme: Kashmiri Wazwan feast — rogan josh, rista, kahwa tea, burnt saffron" },
  { name: "MAHARASHTRIAN_KOLHAPURI", instruction: "Theme: Kolhapuri fiery kitchen — misal pav tear gas, tambda rassa, excessive red chilli" },
  { name: "BENGALURU_TECH_PARK_CAFE", instruction: "Theme: Tech park cafeteria — cold subway sandwich, robotic machine coffee, depressing meal box" },
  { name: "HIGHWAY_TRUCK_STOP_DHABA", instruction: "Theme: Late night highway truck dhaba — black kali daal, charred tandoori roti, raw onion & green chilli" },
  { name: "FAST_FOOD_BURGER_JOINT", instruction: "Theme: Greasy fast food burger joint — soggy fries, flat diluted soda, mystery patty" },
  { name: "ORGANIC_VEGAN_CLEANSE", instruction: "Theme: Pretentious organic detox cleanse — bitter green sludge juice, tasteless tofu, chia seed slime" },
  { name: "CHAAT_GALLI_STALL", instruction: "Theme: Spicy chaat galli — papdi chaat, dahi bhalla drowned in sweet saunth, spicy aloo tikki" },
  { name: "ICE_CREAM_GOLA_CART", instruction: "Theme: Summer ice gola cart — kala khatta syrup, chemical ice bar, melted kulfi stick" },
  { name: "DESI_SWEET_MEAT_CURRY", instruction: "Theme: Rich meat curry kitchen — nihari floating in 2 inches of roghan oil, paya soup" },
];

export const ROAST_GENRE_COUNT = PERSONAS.length * FORMATS.length * TWISTS.length * CULINARY_DOMAINS.length;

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

/** Picks a persona × format × twist × culinary domain combo this chat hasn't seen recently. */
export function pickRoastGenre(chatId: number): RoastGenre {
  const seen = recentCombos.get(chatId) ?? new Set<string>();

  for (let attempt = 0; attempt < 20; attempt++) {
    const persona = PERSONAS[Math.floor(Math.random() * PERSONAS.length)];
    const format = FORMATS[Math.floor(Math.random() * FORMATS.length)];
    const twist = TWISTS[Math.floor(Math.random() * TWISTS.length)];
    const domain = CULINARY_DOMAINS[Math.floor(Math.random() * CULINARY_DOMAINS.length)];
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

  return { key: "fallback", persona: PERSONAS[0], format: FORMATS[0], twist: TWISTS[0], domain: CULINARY_DOMAINS[0] };
}

/** Prompt block describing the picked food genre to the model. */
export function describeGenre(g: RoastGenre, lang: string = "hi"): string {
  const langRule = lang === "en"
    ? "- Speak in NATURAL, DIRECT, RAW ENGLISH. Direct, straight-to-the-point savage burns in pure English with zero Hindi words."
    : "- Speak in NATURAL, DIRECT, RAW HINGLISH. Direct, straight-to-the-point savage burns (sidhe language me roast jaisa lage).";

  return `🍽️ REGIONAL CULINARY UNIVERSE: ${g.domain.name} (${g.domain.instruction})
🎭 FOOD PERSONA — you ARE: ${g.persona.name} (${g.persona.instruction})
📜 FOOD FORMAT — deliver it as: ${g.format.name} (${g.format.instruction})
🌶️ SECRET FOOD SPICE: ${g.twist.name} (${g.twist.instruction})

🚨 MANDATORY NOVELTY & STYLE RULES:
${langRule}
- Weave the unique dishes, smells, and ingredients of ${g.domain.name} into natural insults.
- FORBIDDEN TO USE REPETITIVE CLICHÉS. Every line must feel like a brand-new, customized comedic masterpiece.`;
}
