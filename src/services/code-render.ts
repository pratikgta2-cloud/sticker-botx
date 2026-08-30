import sharp from "sharp";

let createCanvas: any;
try {
  const canvas = await import("canvas");
  createCanvas = canvas.createCanvas;
} catch {
  createCanvas = () => { throw new Error("canvas module not available"); };
}

const CODE_FONT = "Consolas, 'Courier New', monospace";

const DARK_SYNTAX_THEME = {
  text: "#ABB2BF",      // Off-white / light gray
  keyword: "#C678DD",   // Soft Purple
  string: "#98C379",    // Soft Green
  comment: "#7F848E",   // Slate Gray
  number: "#D19A66",    // Soft Orange
  func: "#61AFEF",      // Soft Blue
  operator: "#56B6C2",  // Soft Cyan
};

const GRADIENTS = [
  ["#667EEA", "#764BA2"], // Purple-indigo
  ["#F093FB", "#F5576C"], // Pink-red
  ["#4FACFE", "#00F2FE"], // Blue-cyan
  ["#43E97B", "#38F9D7"], // Green-cyan
  ["#FA709A", "#FEE140"], // Pink-yellow
  ["#A18CD1", "#FBC2EB"], // Lavender
  ["#FF0844", "#FFB199"], // Bright red-orange
  ["#00D2FF", "#3A7BD5"], // Ocean blue
  ["#F5AF19", "#F12711"], // Sunset orange
  ["#c471f5", "#fa71cd"], // Pastel magenta
];

const JS_KEYWORDS = new Set([
  "const", "let", "var", "function", "return", "if", "else", "for", "while", "do",
  "switch", "case", "break", "continue", "new", "this", "class", "extends", "super",
  "import", "export", "default", "from", "async", "await", "try", "catch", "finally",
  "throw", "typeof", "instanceof", "in", "of", "true", "false", "null", "undefined",
  "void", "delete", "yield", "static", "get", "set", "constructor",
]);

const TS_KEYWORDS = new Set([
  "const", "let", "var", "function", "return", "if", "else", "for", "while", "do",
  "switch", "case", "break", "continue", "new", "this", "class", "extends", "super",
  "import", "export", "default", "from", "async", "await", "try", "catch", "finally",
  "throw", "typeof", "instanceof", "in", "of", "true", "false", "null", "undefined",
  "void", "delete", "yield", "static", "get", "set", "constructor",
  "type", "interface", "enum", "implements", "abstract", "as", "is", "keyof",
  "readonly", "private", "protected", "public", "override", "declare", "namespace",
  "string", "number", "boolean", "any", "void", "never", "unknown", "object",
]);

interface Token {
  text: string;
  color: string;
}

function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  const theme = DARK_SYNTAX_THEME;
  let i = 0;

  while (i < line.length) {
    // Single-line comment
    if (line[i] === "/" && line[i + 1] === "/") {
      tokens.push({ text: line.slice(i), color: theme.comment });
      break;
    }

    // Multi-line comment
    if (line[i] === "/" && line[i + 1] === "*") {
      const end = line.indexOf("*/", i + 2);
      if (end !== -1) {
        tokens.push({ text: line.slice(i, end + 2), color: theme.comment });
        i = end + 2;
      } else {
        tokens.push({ text: line.slice(i), color: theme.comment });
        break;
      }
      continue;
    }

    // Strings (double quote)
    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length && line[j] !== '"') {
        if (line[j] === "\\") j++;
        j++;
      }
      tokens.push({ text: line.slice(i, j + 1), color: theme.string });
      i = j + 1;
      continue;
    }

    // Strings (single quote)
    if (line[i] === "'") {
      let j = i + 1;
      while (j < line.length && line[j] !== "'") {
        if (line[j] === "\\") j++;
        j++;
      }
      tokens.push({ text: line.slice(i, j + 1), color: theme.string });
      i = j + 1;
      continue;
    }

    // Template literals
    if (line[i] === "`") {
      let j = i + 1;
      while (j < line.length && line[j] !== "`") {
        if (line[j] === "\\") j++;
        j++;
      }
      tokens.push({ text: line.slice(i, j + 1), color: theme.string });
      i = j + 1;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(line[i]) && (i === 0 || /[\s(,=+\-*/<>!\[]/.test(line[i - 1]))) {
      let j = i;
      while (j < line.length && /[0-9.xXa-fA-F_]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), color: theme.number });
      i = j;
      continue;
    }

    // Words (keywords, identifiers)
    if (/[a-zA-Z_$]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[a-zA-Z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);

      if (JS_KEYWORDS.has(word) || TS_KEYWORDS.has(word)) {
        tokens.push({ text: word, color: theme.keyword });
      } else if (j < line.length && line[j] === "(") {
        tokens.push({ text: word, color: theme.func });
      } else {
        tokens.push({ text: word, color: theme.text });
      }
      i = j;
      continue;
    }

    // Operators
    if (/[+\-*/%=<>!&|^~?:]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[+\-*/%=<>!&|^~?:]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), color: theme.operator });
      i = j;
      continue;
    }

    // Brackets and other characters
    tokens.push({ text: line[i], color: theme.text });
    i++;
  }

  return tokens;
}

export async function renderCodeSticker(code: string): Promise<Buffer> {
  const SIZE = 1024;
  const PADDING = 80; // Sleek outer padding
  const LINE_HEIGHT = 32; // Better line spacing
  const FONT_SIZE = 22; // Slightly larger code font
  const gradient = GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)];

  const lines = code.split("\n").slice(0, 30);
  const lineCount = lines.length;
  const lineNumberWidth = 45;

  const codeHeight = lineCount * LINE_HEIGHT;
  const headerHeight = 55; // Solid header height
  
  // Total window dimensions
  const winW = SIZE - PADDING * 2;
  const winH = headerHeight + codeHeight + 50; // extra padding at bottom
  
  const totalHeight = winH + PADDING * 2;
  const canvasHeight = Math.max(400, Math.min(SIZE, totalHeight));

  const canvas = createCanvas(SIZE, canvasHeight);
  const ctx = canvas.getContext("2d");

  // 1. Draw outer background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, SIZE, canvasHeight);
  bgGrad.addColorStop(0, gradient[0]);
  bgGrad.addColorStop(1, gradient[1]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, SIZE, canvasHeight);

  // 2. Draw macOS Window Shadow
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 15;

  const winX = PADDING;
  const winY = PADDING;
  const winRadius = 14;

  // 3. Draw Solid Window Body (Apple Dark style)
  ctx.fillStyle = "#15171C"; // Sleek deep-slate/black editor background
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winRadius);
  ctx.fill();

  // Reset shadow for subsequent drawings
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // 4. Draw Header background (slightly darker than window body)
  ctx.fillStyle = "#0F1015";
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, headerHeight, [winRadius, winRadius, 0, 0]);
  ctx.fill();

  // 5. Draw Header border separator
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.fillRect(winX, winY + headerHeight - 1, winW, 1);

  // 6. Draw Window buttons (macOS style 3 dots)
  const dotY = winY + headerHeight / 2;
  const dotColors = ["#FF5F56", "#FFBD2E", "#27C93F"];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = dotColors[i];
    ctx.beginPath();
    ctx.arc(winX + 22 + i * 20, dotY, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. Draw Tab Title / Filename in header
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.font = `14px ${CODE_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("index.js", winX + winW / 2, dotY);

  // 8. Draw Window thin border (inner glass border)
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(winX, winY, winW, winH, winRadius);
  ctx.stroke();

  // 9. Draw Code and Line Numbers
  ctx.font = `${FONT_SIZE}px ${CODE_FONT}`;
  ctx.textBaseline = "top";

  const codeStartX = winX + 30 + lineNumberWidth;
  const codeStartY = winY + headerHeight + 25;

  for (let i = 0; i < lineCount; i++) {
    const y = codeStartY + i * LINE_HEIGHT;
    const line = lines[i];

    // Draw Line Number (Right-aligned)
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.fillText(`${i + 1}`, winX + 20 + lineNumberWidth, y);

    // Separator line
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    ctx.fillRect(winX + 25 + lineNumberWidth, y, 1.5, LINE_HEIGHT);

    // Tokenized Code
    ctx.textAlign = "left";
    const tokens = tokenizeLine(line);
    let x = codeStartX;
    for (const token of tokens) {
      ctx.fillStyle = token.color;
      ctx.fillText(token.text, x, y);
      x += ctx.measureText(token.text).width;
    }
  }

  // Convert to WebP sticker (512x512)
  const pngBuffer = canvas.toBuffer("image/png");
  const webpBuffer = await sharp(pngBuffer)
    .resize(512, 512, { kernel: "lanczos3" })
    .webp({ quality: 95, effort: 0 })
    .toBuffer();

  return webpBuffer;
}
