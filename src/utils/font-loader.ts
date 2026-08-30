import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { readdirSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = join(__dirname, "..", "assets", "fonts");

let loaded = false;

// Lazy-load canvas registerFont to avoid crashing on Vercel serverless
async function getRegisterFont(): Promise<(path: string, opts: { family: string }) => void> {
  try {
    const canvasModule = await import("canvas");
    return canvasModule.registerFont;
  } catch {
    return () => {};
  }
}

const registeredFonts = new Set<string>();

const TOP_READABLE_FONTS = [
  { path: join(__dirname, "..", "assets", "Anton-Regular.ttf"), family: "Anton" },
  { path: join(__dirname, "..", "assets", "NotoSansDevanagari-Bold.ttf"), family: "Noto Sans Devanagari" },
  { path: join(FONTS_DIR, "BebasNeue.ttf"), family: "BebasNeue" },
  { path: join(FONTS_DIR, "Bangers.ttf"), family: "Bangers" },
  { path: join(FONTS_DIR, "TitanOne.ttf"), family: "TitanOne" },
  { path: join(FONTS_DIR, "LuckiestGuy-Regular.ttf"), family: "LuckiestGuy-Regular" },
  { path: join(FONTS_DIR, "Righteous.ttf"), family: "Righteous" },
  { path: join(FONTS_DIR, "Fredoka-Bold.ttf"), family: "Fredoka-Bold" },
  { path: join(FONTS_DIR, "Poppins-Bold.ttf"), family: "Poppins-Bold" },
  { path: join(FONTS_DIR, "Baloo2-Regular.ttf"), family: "Baloo2-Regular" },
  { path: join(FONTS_DIR, "Bungee.ttf"), family: "Bungee" },
];

export async function loadAllFonts() {
  if (loaded) return;
  loaded = true;

  const registerFont = await getRegisterFont();
  let count = 0;

  // 1. Immediately register the top high-legibility bold fonts
  for (const font of TOP_READABLE_FONTS) {
    try {
      registerFont(font.path, { family: font.family });
      registeredFonts.add(font.family.toLowerCase());
      count++;
    } catch {}
  }

  // 2. Load all remaining fonts
  try {
    const files = readdirSync(FONTS_DIR).filter((f) => f.endsWith(".ttf"));
    for (const file of files) {
      const family = file.replace(".ttf", "").replace(/-Regular$/, "");
      if (!registeredFonts.has(family.toLowerCase())) {
        try {
          registerFont(join(FONTS_DIR, file), { family });
          registeredFonts.add(family.toLowerCase());
          count++;
        } catch {}
      }
    }
  } catch {}
}

export async function loadFontByName(fontName: string): Promise<boolean> {
  if (!fontName) return false;
  const cleanName = fontName.trim();
  const lowerName = cleanName.toLowerCase();
  if (registeredFonts.has(lowerName)) return true;

  const registerFont = await getRegisterFont();
  try {
    const files = readdirSync(FONTS_DIR);
    const match = files.find((f) => f.toLowerCase().replace(".ttf", "").includes(lowerName));
    if (match) {
      const family = match.replace(".ttf", "");
      registerFont(join(FONTS_DIR, match), { family });
      registeredFonts.add(lowerName);
      registeredFonts.add(family.toLowerCase());
      return true;
    }
  } catch {}
  return false;
}
