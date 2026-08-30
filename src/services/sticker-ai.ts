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

const AVAILABLE_STYLES = [
  "classic", "extrude3d", "rainbow", "neon_glow", "chrome",
  "shadow3d", "diecut", "retro_shadow", "fire", "ice",
  "gold_foil", "double_outline", "comic_pop", "gradient_stroke",
  "candy", "sunset", "ocean_wave", "lava", "galaxy",
  "pastel_soft", "graffiti", "pixel_edge", "emboss", "holographic",
  "toxic", "blood", "electric", "vapor_wave", "cotton_candy",
  "forest", "sunrise", "steel", "copper", "ruby",
  "sapphire", "emerald", "amethyst", "bronze", "platinum",
  "bubblegum", "watercolor", "chalk", "vintage", "glitch",
  "outline_only", "double_stroke", "inner_shadow", "long_shadow",
  "neon_outline", "tri_gradient", "striped", "dotted_fill",
  "cyberpunk_glitch", "matrix_hacker", "superhero_action", "sticker_badge",
  "arcade_8bit", "gummy_candy", "glassmorphism", "neon_sign",
  "fireworks_spark", "retro_synthwave", "lava_lamp", "metallic_silver",
  "kawaii_pastel", "cosmic_nebula", "graffiti_tag", "pop_art_dots",
  "golden_glow", "frozen_frost", "midnight_cyber", "cutout_newspaper",
  "origami_folded", "chunky_3d", "soft_cloud", "retro_tv", "candy_cane",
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

const SYSTEM_PROMPT = `You are a sticker design AI. Given text for a Telegram sticker, analyze the mood/meaning and pick the PERFECT visual design.

You MUST reply with ONLY valid JSON, no markdown, no explanation. Format:
{"style":"<style>","font":"<font>","color":"<hex>","gradient":["<hex1>","<hex2>"],"decorations":["<deco1>","<deco2>"],"mood":"<one_word>"}

Rules:
- style MUST be one of: ${AVAILABLE_STYLES.join(", ")}
- font MUST be one of: ${AVAILABLE_FONTS.join(", ")}
- color: pick a vibrant hex color that matches the text mood
- gradient: pick 2 complementary hex colors for gradient (or null if solid color fits better)
- decorations: pick 1-3 from: ${AVAILABLE_DECORATIONS.join(", ")}
- mood: single word describing the feeling

Design guidelines:
- Love/romance text → candy, bubblegum, pastel_soft, cotton_candy + hearts + pink/red gradients + Pacifico/Lobster font
- Angry/fierce text → fire, lava, blood, graffiti + no hearts + red/orange + Bangers/BlackOpsOne font
- Cool/chill text → ice, ocean_wave, chrome, vapor_wave + sparkles + blue/cyan + Comfortaa/Orbitron font
- Funny/meme text → comic_pop, glitch, extrude3d + sprinkles + bright yellow/green + LuckiestGuy/Bangers font
- Royal/luxury text → gold_foil, chrome, platinum + diamonds + gold colors + AbrilFatface/PlayfairDisplay font
- Dark/edgy text → neon_glow, toxic, electric, galaxy + stars + neon colors + Creepster/RubikBurned font
- Nature text → forest, sunrise, watercolor + leaves + green/earth tones + Caveat/Courgette font
- Party/celebration → rainbow, holographic, tri_gradient + sprinkles + vibrant colors + Bangers/BubblegumSans font
- Names/casual → diecut, classic, double_outline + stars + clean colors + Poppins-Bold/FredokaOne font
- Gaming text → pixel_edge, neon_glow, electric + crosses + neon + PressStart2P/Silkscreen/Orbitron font
- Retro text → retro_shadow, vintage, chalk + dots + warm tones + SedgwickAveDisplay/PermanentMarker font

Pick colors that create visual harmony. Contrast is key — make it POP!`;

/**
 * Use Mistral AI to analyze text and pick the perfect sticker design.
 * Falls back to random if AI fails (to not block sticker generation).
 */
export async function analyzeTextForSticker(text: string): Promise<StickerDesign | null> {
  try {
    const creativeMoods = [
      "highly futuristic and neon-based",
      "cute, soft, bubblegum aesthetic",
      "edgy, glitch, retro gaming vibe",
      "bold, high-impact comic pop style",
      "premium, elegant, gold or chrome metallic design",
      "dreamy, cosmic, galaxy style",
      "vibrant, multi-colored rainbow celebration",
      "minimalist but colorful outline/stroke style",
      "funky, distressed graffiti/grunge text style",
      "fresh, organic watercolor style"
    ];
    const randomMoodGuideline = creativeMoods[Math.floor(Math.random() * creativeMoods.length)];

    const result = await callAIRace(
      [PROVIDERS.mistral("mistral-small-latest")],
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Design a sticker for this text: "${text}".
Style Direction guideline to spark creativity (you can adjust colors/style/font to match this or the text mood): ${randomMoodGuideline}.
Make sure this design is fresh, highly distinct, and fully POPPING! Seed: ${Math.random().toString(36).substring(7)}` },
      ],
      { temperature: 0.85, maxTokens: 200 },
      "StickerAI"
    );

    // Parse JSON from response (handle markdown-wrapped JSON too)
    let jsonStr = result.trim();
    // Strip markdown code block if present
    if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
    }

    const parsed = JSON.parse(jsonStr);

    // Validate & sanitize
    const design: StickerDesign = {
      style: AVAILABLE_STYLES.includes(parsed.style) ? parsed.style : "classic",
      font: AVAILABLE_FONTS.includes(parsed.font) ? parsed.font : "Poppins-Bold",
      primaryColor: /^#[0-9A-Fa-f]{6}$/.test(parsed.color) ? parsed.color : "#FF6B6B",
      gradientColors: Array.isArray(parsed.gradient) && parsed.gradient.length === 2 &&
        /^#[0-9A-Fa-f]{6}$/.test(parsed.gradient[0]) && /^#[0-9A-Fa-f]{6}$/.test(parsed.gradient[1])
        ? parsed.gradient : null,
      decorations: Array.isArray(parsed.decorations)
        ? parsed.decorations.filter((d: string) => AVAILABLE_DECORATIONS.includes(d))
        : ["stars"],
      mood: parsed.mood || "neutral",
    };

    console.log(`[StickerAI] Text: "${text}" → Style: ${design.style}, Font: ${design.font}, Color: ${design.primaryColor}, Mood: ${design.mood}`);
    return design;
  } catch (err: any) {
    console.error("[StickerAI] AI analysis failed, using random:", err.message);
    return null;
  }
}
