import sharp from "sharp";

// ✂️ Core / Utility
// (Remove BG and Make Sticker are handled in edit.ts / bg-remover.ts)

export async function applyRoundCorners(inputBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(inputBuffer).metadata();
  const width = metadata.width || 512;
  const height = metadata.height || 512;
  const r = Math.min(width, height) * 0.15; // 15% rounding

  const roundedCorners = Buffer.from(
    `<svg><rect x="0" y="0" width="${width}" height="${height}" rx="${r}" ry="${r}"/></svg>`
  );

  return await sharp(inputBuffer)
    .composite([{ input: roundedCorners, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

export async function applyCircleCrop(inputBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(inputBuffer).metadata();
  const width = metadata.width || 512;
  const height = metadata.height || 512;
  const minDim = Math.min(width, height);
  const r = minDim / 2;

  const circle = Buffer.from(
    `<svg width="${width}" height="${height}"><circle cx="${width/2}" cy="${height/2}" r="${r}"/></svg>`
  );

  return await sharp(inputBuffer)
    .composite([{ input: circle, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

export async function applyMirror(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer)
    .flop() // horizontal mirror
    .toBuffer();
}

// ✨ Lighting & Adjustments
export async function applyBrighten(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).modulate({ brightness: 1.4 }).toBuffer();
}

export async function applyDarken(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).modulate({ brightness: 0.6 }).toBuffer();
}

export async function applyVibrant(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).modulate({ saturation: 1.8 }).toBuffer();
}

export async function applyMuted(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).modulate({ saturation: 0.4 }).toBuffer();
}

export async function applyHighContrast(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).linear(1.5, -0.25 * 255).toBuffer();
}

// 📸 Classic Filters
export async function applyGrayscale(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).grayscale().toBuffer();
}

export async function applySepia(inputBuffer: Buffer): Promise<Buffer> {
  // Sepia tint using recomb
  return await sharp(inputBuffer)
    .recomb([
      [0.393, 0.769, 0.189],
      [0.349, 0.686, 0.168],
      [0.272, 0.534, 0.131]
    ])
    .toBuffer();
}

export async function applyInvert(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).negate({ alpha: false }).toBuffer();
}

export async function applyVintage(inputBuffer: Buffer): Promise<Buffer> {
  // Vintage tint + slight desaturation + low contrast
  return await sharp(inputBuffer)
    .modulate({ saturation: 0.8 })
    .tint({ r: 200, g: 150, b: 100 })
    .toBuffer();
}

export async function applyVignette(inputBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(inputBuffer).metadata();
  const width = metadata.width || 512;
  const height = metadata.height || 512;
  
  const vignetteSvg = Buffer.from(`
    <svg width="${width}" height="${height}">
      <defs>
        <radialGradient id="vgrad">
          <stop offset="50%" stop-color="black" stop-opacity="0" />
          <stop offset="100%" stop-color="black" stop-opacity="0.8" />
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#vgrad)"/>
    </svg>
  `);

  return await sharp(inputBuffer)
    .composite([{ input: vignetteSvg, blend: 'multiply' }])
    .toBuffer();
}

// 🎨 Artistic & Stylized
export async function applyOilPainting(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).median(5).toBuffer();
}

export async function applyPencilSketch(inputBuffer: Buffer): Promise<Buffer> {
  // Edge detection + grayscale + invert
  const edges = await sharp(inputBuffer)
    .grayscale()
    .convolve({
      width: 3, height: 3,
      kernel: [
        -1, -1, -1,
        -1,  8, -1,
        -1, -1, -1
      ]
    })
    .negate()
    .toBuffer();
    
  return edges;
}

export async function applyDuotone(inputBuffer: Buffer): Promise<Buffer> {
  // Blue/Pink mapping using tint
  return await sharp(inputBuffer)
    .grayscale()
    .tint({ r: 255, g: 0, b: 128 }) // mapping midtones to hot pink
    .toBuffer();
}

export async function applyPosterize(inputBuffer: Buffer): Promise<Buffer> {
  // Reduce colors using boolean operation approximation (quantization)
  // Sharp doesn't have a direct posterize, but we can lower the color depth to 4 colors
  return await sharp(inputBuffer)
    .png({ colors: 4 })
    .toBuffer();
}

export async function applyPopArt(inputBuffer: Buffer): Promise<Buffer> {
  // Create 4 tinted quadrants
  const metadata = await sharp(inputBuffer).metadata();
  const width = metadata.width || 512;
  const height = metadata.height || 512;
  const halfW = Math.floor(width/2);
  const halfH = Math.floor(height/2);

  const base = await sharp(inputBuffer).resize(halfW, halfH).toBuffer();

  const tl = await sharp(base).tint({r:255, g:0, b:0}).toBuffer();
  const tr = await sharp(base).tint({r:0, g:255, b:0}).toBuffer();
  const bl = await sharp(base).tint({r:0, g:0, b:255}).toBuffer();
  const br = await sharp(base).tint({r:255, g:255, b:0}).toBuffer();

  return await sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 255 } }
  })
    .composite([
      { input: tl, left: 0, top: 0 },
      { input: tr, left: halfW, top: 0 },
      { input: bl, left: 0, top: halfH },
      { input: br, left: halfW, top: halfH },
    ])
    .toBuffer();
}

// 🌀 Special Effects
export async function applyGlow(inputBuffer: Buffer, color: { r: number, g: number, b: number }): Promise<Buffer> {
  const imgWithAlpha = await sharp(inputBuffer).ensureAlpha().toBuffer();
  const alphaMask = await sharp(imgWithAlpha).extractChannel('alpha').toBuffer();
  const metadata = await sharp(imgWithAlpha).metadata();
  const width = metadata.width || 512;
  const height = metadata.height || 512;

  const solidColor = await sharp({
    create: { width, height, channels: 4, background: { ...color, alpha: 255 } }
  }).png().toBuffer();

  const coloredSilhouette = await sharp(solidColor)
    .composite([{ input: alphaMask, blend: 'dest-in' }])
    .png()
    .toBuffer();

  const glowLayer = await sharp(coloredSilhouette)
    .blur(15)
    .png()
    .toBuffer();

  const expandedSize = { top: 30, bottom: 30, left: 30, right: 30, background: { r: 0, g: 0, b: 0, alpha: 0 } };
  const expandedGlow = await sharp(glowLayer).extend(expandedSize).toBuffer();
  const expandedOriginal = await sharp(imgWithAlpha).extend(expandedSize).toBuffer();

  return await sharp(expandedGlow)
    .composite([{ input: expandedOriginal, blend: 'over' }])
    .png()
    .toBuffer();
}

export async function applyGlitch(inputBuffer: Buffer): Promise<Buffer> {
  const rChannel = await sharp(inputBuffer).extractChannel('red').toBuffer();
  const gChannel = await sharp(inputBuffer).extractChannel('green').toBuffer();
  const bChannel = await sharp(inputBuffer).extractChannel('blue').toBuffer();
  const aChannel = await sharp(inputBuffer).ensureAlpha().extractChannel('alpha').toBuffer();

  const metadata = await sharp(inputBuffer).metadata();
  const w = metadata.width || 512;
  const h = metadata.height || 512;
  
  const shiftAmount = Math.max(5, Math.floor(w * 0.02));

  // Shift red right, blue left
  const rShifted = await sharp(rChannel).extend({ left: shiftAmount, right: 0 }).resize(w, h, { fit: 'cover' }).toBuffer();
  const bShifted = await sharp(bChannel).extend({ left: 0, right: shiftAmount }).resize(w, h, { fit: 'cover' }).toBuffer();

  // Recombine using raw pixels (which is complex with composite, so we just use recomb hack or joinChannel)
  return await sharp(gChannel) // Base it on green
    .joinChannel([rShifted, bShifted, aChannel])
    .toColorspace('srgb') // Fix output colorspace
    .toBuffer();
}

export async function applyDreamy(inputBuffer: Buffer): Promise<Buffer> {
  const blurred = await sharp(inputBuffer).blur(8).modulate({ brightness: 1.2 }).toBuffer();
  // Overlay original at 50% opacity onto blurred
  const originalOverlay = await sharp(inputBuffer).ensureAlpha().toBuffer();
  // We can't easily set 50% opacity on inputBuffer for composite in pure sharp without SVG hacking, 
  // so we'll just composite blurred over original with screen blend mode
  return await sharp(inputBuffer)
    .composite([{ input: blurred, blend: 'screen' }])
    .toBuffer();
}

export async function applyThermal(inputBuffer: Buffer): Promise<Buffer> {
  // Tint heatmap: mapping luminance to a specific tint (False color mapping is hard in pure sharp)
  // We will do a heavily saturated posterized tint
  return await sharp(inputBuffer)
    .recomb([
      [0.0, 1.0, 1.0],
      [1.0, -1.0, 1.0],
      [1.0, 0.0, -1.0]
    ])
    .modulate({ saturation: 2.0 })
    .toBuffer();
}

// 🔍 Details & Distortions
export async function applyBlur(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).blur(5).toBuffer();
}

export async function applySharpen(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).sharpen({ sigma: 2, m1: 1, m2: 2 }).toBuffer();
}

export async function applyPixelate(inputBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(inputBuffer).metadata();
  const w = metadata.width || 512;
  const h = metadata.height || 512;
  const sW = Math.max(1, Math.floor(w / 10));
  const sH = Math.max(1, Math.floor(h / 10));

  const small = await sharp(inputBuffer).resize(sW, sH, { kernel: "nearest" }).toBuffer();
  return await sharp(small).resize(w, h, { kernel: "nearest" }).toBuffer();
}

export async function applyEmboss(inputBuffer: Buffer): Promise<Buffer> {
  return await sharp(inputBuffer).convolve({
    width: 3, height: 3,
    kernel: [
      -2, -1,  0,
      -1,  1,  1,
       0,  1,  2
    ]
  }).toBuffer();
}

export async function applyOutline(inputBuffer: Buffer): Promise<Buffer> {
  const imgWithAlpha = await sharp(inputBuffer).ensureAlpha().toBuffer();
  const alphaMask = await sharp(imgWithAlpha).extractChannel('alpha').toBuffer();
  const metadata = await sharp(imgWithAlpha).metadata();
  const w = metadata.width || 512;
  const h = metadata.height || 512;

  const solidBlack = await sharp({
    create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 255 } }
  }).png().toBuffer();

  const blackSilhouette = await sharp(solidBlack)
    .composite([{ input: alphaMask, blend: 'dest-in' }])
    .png()
    .toBuffer();

  // Dilate using blur and high threshold
  const dilated = await sharp(blackSilhouette)
    .blur(3)
    .threshold(1) // anything above 1 becomes 255
    .png()
    .toBuffer();

  const expandedSize = { top: 15, bottom: 15, left: 15, right: 15, background: { r: 0, g: 0, b: 0, alpha: 0 } };
  const expandedOutline = await sharp(dilated).extend(expandedSize).toBuffer();
  const expandedOriginal = await sharp(imgWithAlpha).extend(expandedSize).toBuffer();

  return await sharp(expandedOutline)
    .composite([{ input: expandedOriginal, blend: 'over' }])
    .png()
    .toBuffer();
}

// 🌆 New Features
export async function applyCyberpunk(inputBuffer: Buffer): Promise<Buffer> {
  // High contrast + shifted colors (cyan/magenta dominance)
  return await sharp(inputBuffer)
    .modulate({ saturation: 1.5 })
    .recomb([
      [0.2, 0.0, 0.8], // Boost blue in red channel (creates magenta)
      [0.0, 0.8, 0.2], // Standard green
      [0.8, 0.0, 0.2]  // Boost red in blue channel
    ])
    .linear(1.2, -0.1 * 255)
    .toBuffer();
}

export async function applyScanlines(inputBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(inputBuffer).metadata();
  const width = metadata.width || 512;
  const height = metadata.height || 512;
  
  // Create scanlines SVG
  const svg = `<svg width="${width}" height="${height}">
    <pattern id="scanline" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="2" fill="black" fill-opacity="0.3"/>
    </pattern>
    <rect width="${width}" height="${height}" fill="url(#scanline)"/>
  </svg>`;
  
  return await sharp(inputBuffer)
    .composite([{ input: Buffer.from(svg), blend: 'overlay' }])
    .toBuffer();
}

export async function applyComic(inputBuffer: Buffer): Promise<Buffer> {
  // Edge detection + posterize-like effect
  const base = await sharp(inputBuffer).modulate({ saturation: 1.4 }).toBuffer();
  
  const edges = await sharp(base)
    .grayscale()
    .convolve({
      width: 3, height: 3,
      kernel: [-1, -1, -1, -1, 8, -1, -1, -1, -1]
    })
    .negate()
    .threshold(200) // black lines
    .toBuffer();

  return await sharp(base)
    .composite([{ input: edges, blend: 'multiply' }])
    .toBuffer();
}

export async function applyTint(inputBuffer: Buffer, r: number, g: number, b: number): Promise<Buffer> {
  return await sharp(inputBuffer)
    .tint({ r, g, b })
    .toBuffer();
}
