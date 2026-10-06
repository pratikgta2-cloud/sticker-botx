import { callAIRace, PROVIDERS } from "./ai-client.js";

// ─── Types matching text-sticker.ts ───
export interface StickerDesign {
  style: string;
  font: string;
  primaryColor: string;
  gradientColors: [string, string] | null;
  decorations: string[];
  mood: string;
}

export const DEVANAGARI_FONTS = [
  "Modak", "Kalam-Bold", "Baloo2-Regular", "Chonburi", "Mogra", "KumarOne", "Lalezar"
];

const AVAILABLE_STYLES = [
  "classic", "extrude3d", "extrude3d_v2", "rainbow", "neon_glow", "chrome",
  "liquid_gold", "shadow3d", "diecut", "diecut_badge", "retro_shadow", "fire", "fire_inferno_v2", "ice",
  "gold_foil", "double_outline", "comic_pop", "gradient_stroke",
  "candy", "sunset", "ocean_wave", "lava", "galaxy",
  "pastel_soft", "graffiti", "pixel_edge", "emboss", "holographic",
  "toxic", "blood", "electric", "vapor_wave", "cotton_candy",
  "forest", "sunrise", "steel", "copper", "ruby",
  "sapphire", "emerald", "amethyst", "bronze", "platinum",
  "bubblegum", "watercolor", "chalk", "vintage", "glitch", "chromatic_glitch",
  "outline_only", "double_stroke", "inner_shadow", "long_shadow",
  "neon_outline", "tri_gradient", "striped", "dotted_fill",
  "cyberpunk_glitch", "matrix_hacker", "superhero_action", "sticker_badge",
  "arcade_8bit", "gummy_candy", "glassmorphism", "glassmorphism_v2", "neon_sign",
  "fireworks_spark", "retro_synthwave", "lava_lamp", "metallic_silver",
  "kawaii_pastel", "cosmic_nebula", "graffiti_tag", "pop_art_dots",
  "golden_glow", "frozen_frost", "midnight_cyber", "cutout_newspaper",
  "origami_folded", "chunky_3d", "soft_cloud", "retro_tv", "candy_cane",
  // ─── NEW TXT 2.0 STYLES ───
  "hologram", "liquid_chrome_v2", "embroidery", "graffiti_spray", "newspaper_clip",
  "typewriter", "stamp", "ransom_note", "chalk_board", "woodburn",
  "neon_sign_v2", "terminal", "blueprint", "manga_scream", "bollywood_poster",
  "desi_truck", "mosaic", "smoke_text", "diamond_plate", "stained_glass",
  "aurora", "sand_writing", "ice_cream_drip", "pixel_retro", "circuit_board",
  "vaporwave_v2", "gold_foil_v2", "neon_3d", "sakura_text", "lava_glow",
];

const AVAILABLE_FONTS = [
  "Anton", "BebasNeue", "Bangers", "BlackOpsOne", "Creepster", "Lobster",
  "PermanentMarker-Regular", "PressStart2P", "Righteous", "Russo",
  "RubikMonoOne", "Sigmar", "Staatliches-Regular", "Shrikhand",
  "LuckiestGuy-Regular", "Modak", "PatuaOne", "PassionOne",
  "Pacifico", "AlfaSlabOne-Regular", "AbrilFatface", "Bungee",
  "FjallaOne", "Oswald-Regular", "Poppins-Bold", "FredokaOne-Regular",
  "LilitaOne", "BubblegumSans", "ConcertOne", "Lemon", "Audiowide", "Monoton",
  "Fascinate", "Knewave", "Comfortaa-Regular", "Courgette", "BungeeShade",
  "Caveat", "Orbitron", "RubikGlitch", "Silkscreen", "Bungee-Inline", "Rowdies",
  "Rubik-Puddles", "Rubik-Wet-Paint", "SedgwickAveDisplay", "RubikBurned",
  "AmaticSC-Bold", "BlackAndWhitePicture", "ChakraPetch-Bold", "FasterOne",
  "FascinateInline", "GreatVibes", "Sacramento", "BungeeHairline",
  "Caprasimo", "CaveatBrush", "Frijole", "Flavors", "Kalam-Bold",
  "Metamorphous", "Michroma", "MysteryQuest", "Nosifer", "PirataOne",
  "Plaster", "RubikDoodleShadow", "RubikIso", "RubikLines",
  "RubikMarkerHatch", "RubikMaze", "RubikMicrobe", "RubikPixels",
  "RubikGlitchPop", "RubikScribble", "RubikStorm", "RubikVinyl",
  "RugeBoogie", "Sail", "Sancreek", "Shojumaru", "Slackey",
  "Smokum", "SpicyRice", "SquadaOne", "UnifrakturMaguntia",
  "VampiroOne", "VastShadow", "Wallpoet", "Yesteryear", "BungeeSpice",
  "TitanOne", "RampartOne", "Cinzel-Bold", "Rubik-Bold", "Fredoka-Bold",
  "Syne-Bold", "Comfortaa-Bold", "AlfaSlabOne",
  "Aladin", "AlexBrush", "Allura", "AlmendraDisplay", "ArchitectsDaughter",
  "Asset", "Astloch-Bold", "Barrio", "BigelowRules", "Boldonse", "Bonbon",
  "BungeeOutline", "Butcherman", "CabinSketch-Bold", "CaesarDressing", "CevicheOne",
  "Chango", "Chicle", "Chonburi", "CinzelDecorative-Bold", "ClickerScript",
  "Codystar", "Coiny", "Combo", "ContrailOne", "Cookie", "CoveredByYourGrace",
  "DeliusUnicase-Bold", "Diplomata", "DiplomataSC", "Eater", "EmblemaOne",
  "EricaOne", "Ewert", "FreckleFace", "FugazOne", "Gaegu-Bold", "Geostar",
  "GeostarFill", "GermaniaOne", "GlassAntiqua", "Glegoo-Bold", "GochiHand",
  "Gorditas-Bold", "Graduate", "GrandHotel", "Griffy", "Gruppo", "Gugi",
  "Handlee", "HennyPenny", "HerrVonMuellerhoff", "HiMelody", "Iceberg",
  "JacquesFrancoisShadow", "JotiOne", "Jua", "Julee", "Junge", "Kavoon",
  "KeaniaOne", "KellySlab", "Kenia", "KirangHaerang", "Kranky", "KumarOne",
  "KumarOneOutline", "Lalezar", "Lancelot", "LavishlyYours", "LeckerliOne",
  "LifeSavers-Bold", "Limelight", "LondrinaOutline", "LondrinaShadow",
  "LondrinaSketch", "LoveYaLikeASister", "LoversQuarrel", "MaShanZheng",
  "Macondo", "MacondoSwashCaps", "Milonga", "Mogra", "NewRocker", "TradeWinds"
];

const AVAILABLE_DECORATIONS = [
  "stars", "sprinkles", "sparkles", "hearts", "leaves", "dots", "diamonds", "crosses", "circle_rings",
  "grid_pattern", "burst_lines", "clouds", "speed_lines", "bubbles", "stitches", "lightning", "confetti", "pixel_hearts"
];

const STICKER_AI_PROVIDERS = [
  PROVIDERS.groq("qwen/qwen3.8-27b"),
  PROVIDERS.groq("openai/gpt-oss-120b"),
  PROVIDERS.cloudflare("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  PROVIDERS.openrouter("nvidia/nemotron-3-super-120b-a12b:free"),
];

const SYSTEM_PROMPT = `You are a text sticker designer AI. Given text for a Telegram sticker, analyze the mood, meaning, and language to pick the PERFECT visual design.

You MUST reply with ONLY valid JSON, no markdown formatting, no explanation. Format:
{"style":"<style>","font":"<font>","color":"<hex>","gradient":["<hex1>","<hex2>"],"decorations":["<deco1>","<deco2>"],"mood":"<one_word>"}

Rules:
- style MUST be one of: ${AVAILABLE_STYLES.join(", ")}
- font MUST be one of: ${AVAILABLE_FONTS.join(", ")}
- color: vibrant hex color matching the text mood
- gradient: 2 complementary hex colors for gradient (or null if solid color)
- decorations: 1-3 from: ${AVAILABLE_DECORATIONS.join(", ")}
- mood: single word describing feeling

Design guidelines:
- Love / Romance / Wholesome → candy, bubblegum, pastel_soft, kawaii_pastel, sakura_text + hearts + pink/red/purple + Pacifico/Lobster
- Angry / Fierce / Savage Roast → fire_inferno_v2, lava, blood, manga_scream, lava_glow + lightning + red/orange + Bangers/BlackOpsOne
- Cool / Chill / Swag → ice, chrome, liquid_gold, liquid_chrome_v2, vaporwave_v2 + sparkles + cyan/gold/blue + Comfortaa/Orbitron
- Meme / Funny / Indian Banter → comic_pop, extrude3d_v2, diecut_badge, desi_truck, bollywood_poster + sprinkles + bright yellow/green/cyan + LuckiestGuy/Bangers
- Tech / Gaming / Glitch → hologram, circuit_board, terminal, chromatic_glitch, matrix_hacker, neon_3d, pixel_retro + crosses/lightning + neon colors + PressStart2P/Orbitron
- Luxury / King / Flex → gold_foil_v2, liquid_gold, diamond_plate, neon_sign_v2 + diamonds + gold/white + AbrilFatface/Cinzel-Bold
- Vintage / Retro / Mystery → typewriter, stamp, ransom_note, newspaper_clip, chalk_board, woodburn + sepia/dark/white + AmaticSC-Bold/Special
- Nature / Mystical → aurora, stained_glass, smoke_text, sand_writing, ice_cream_drip + vibrant gradient + Caveat/Sacramento
- Hindi / Devanagari text → use Hindi-supporting fonts like Modak, Kalam-Bold, Baloo2-Regular, Chonburi, Mogra, Lalezar`;

/**
 * High-speed AI Text Analyzer (Groq ~250ms race).
 * Analyzes mood, language, and styling for god-level text stickers.
 */
export async function analyzeTextForSticker(text: string): Promise<StickerDesign | null> {
  try {
    const isDevanagari = /[\u0900-\u097F]/.test(text);

    const creativeMoods = [
      "futuristic neon cyberpunk aesthetic",
      "cute soft pastel kawaii aesthetic",
      "high impact comic pop action style",
      "liquid gold and chrome metallic sheen",
      "blazing fire inferno heat aesthetic",
      "dreamy cosmic nebula space vibe",
      "vibrant colorful rainbow fiesta",
      "savage dark gothic horror vibe",
      "clean die-cut sticker badge aesthetic",
      "sci-fi glowing hologram and circuit board vibe",
      "retro vintage typewriter and ransom note detective style",
      "colorful desi truck art and bollywood retro poster",
      "ethereal aurora borealis and stained glass glow",
      "street graffiti spray art and dripping urban vibe"
    ];
    const randomMood = creativeMoods[Math.floor(Math.random() * creativeMoods.length)];

    const promptUser = `Design a sticker for text: "${text}".
${isDevanagari ? "IMPORTANT: Text is in Devanagari/Hindi script! Pick from Hindi fonts: Modak, Kalam-Bold, Baloo2-Regular, Chonburi, Mogra, Lalezar." : ""}
Creative aesthetic direction: ${randomMood}.
Make it POP on Telegram stickers! Seed: ${Math.random().toString(36).substring(7)}`;

    const result = await callAIRace(
      STICKER_AI_PROVIDERS,
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: promptUser },
      ],
      { temperature: 0.85, maxTokens: 180 },
      "StickerAI"
    );

    let jsonStr = result.trim();
    if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
    }

    const parsed = JSON.parse(jsonStr);

    let chosenFont = AVAILABLE_FONTS.includes(parsed.font) ? parsed.font : "Poppins-Bold";
    if (isDevanagari && !DEVANAGARI_FONTS.includes(chosenFont)) {
      chosenFont = DEVANAGARI_FONTS[Math.floor(Math.random() * DEVANAGARI_FONTS.length)];
    }

    const design: StickerDesign = {
      style: AVAILABLE_STYLES.includes(parsed.style) ? parsed.style : "classic",
      font: chosenFont,
      primaryColor: /^#[0-9A-Fa-f]{6}$/.test(parsed.color) ? parsed.color : "#FF6B6B",
      gradientColors: Array.isArray(parsed.gradient) && parsed.gradient.length === 2 &&
        /^#[0-9A-Fa-f]{6}$/.test(parsed.gradient[0]) && /^#[0-9A-Fa-f]{6}$/.test(parsed.gradient[1])
        ? parsed.gradient : null,
      decorations: Array.isArray(parsed.decorations)
        ? parsed.decorations.filter((d: string) => AVAILABLE_DECORATIONS.includes(d))
        : ["stars"],
      mood: parsed.mood || "neutral",
    };

    return design;
  } catch (err: any) {
    console.error("[StickerAI] AI analysis failed, falling back to random design:", err.message);
    return null;
  }
}
