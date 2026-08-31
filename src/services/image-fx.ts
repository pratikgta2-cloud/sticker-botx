import sharp from "sharp";

export type FxFilterType = 
  | "glitch" 
  | "neon" 
  | "gold" 
  | "cyber" 
  | "pixelate" 
  | "outline" 
  | "fire" 
  | "ice" 
  | "kawaii" 
  | "vintage" 
  | "invert" 
  | "gothic"
  | "lightning"
  | "toxic"
  | "vaporwave"
  | "sepia"
  | "matrix"
  | "sunset"
  | "cosmic"
  | "monochrome"
  | "deepfry";

export async function applyFxFilter(imageBuffer: Buffer, filter: FxFilterType): Promise<Buffer> {
  const SIZE = 512;
  
  // Normalize input image to transparent 512x512 canvas
  const baseBuf = await sharp(imageBuffer)
    .resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .toBuffer();

  switch (filter) {
    case "glitch": {
      // True Chromatic Aberration RGB Shift + High Voltage Contrast
      const redChannel = await sharp(baseBuf)
        .extractChannel("red")
        .toColourspace("b-w")
        .tint({ r: 255, g: 0, b: 50 })
        .toBuffer();

      const blueChannel = await sharp(baseBuf)
        .extractChannel("blue")
        .toColourspace("b-w")
        .tint({ r: 0, g: 240, b: 255 })
        .toBuffer();

      const greenChannel = await sharp(baseBuf)
        .extractChannel("green")
        .toColourspace("b-w")
        .tint({ r: 0, g: 255, b: 100 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: redChannel, left: -14, top: -4, blend: "add" },
          { input: greenChannel, left: 0, top: 0, blend: "add" },
          { input: blueChannel, left: 14, top: 4, blend: "add" },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "neon": {
      // Electric Cyberpunk Neon Sakura Pink & Electric Cyan Glow
      const neonSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.25, saturation: 2.8 })
        .tint({ r: 255, g: 0, b: 180 })
        .toBuffer();

      const cyanGlow = await sharp(baseBuf)
        .blur(10)
        .tint({ r: 0, g: 240, b: 255 })
        .toBuffer();

      const pinkGlow = await sharp(baseBuf)
        .blur(20)
        .tint({ r: 255, g: 0, b: 220 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: pinkGlow, left: 0, top: 0, blend: "screen" },
          { input: cyanGlow, left: 0, top: 0, blend: "screen" },
          { input: neonSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "gold": {
      // 24K Liquid Gold Metallic Remap
      const goldSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.2, saturation: 2.5 })
        .tint({ r: 255, g: 200, b: 35 })
        .toBuffer();

      const goldGlow = await sharp(baseBuf)
        .blur(12)
        .tint({ r: 255, g: 215, b: 0 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: goldGlow, left: 0, top: 0, blend: "screen" },
          { input: goldSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "cyber": {
      // Synthwave Cyberpunk Glow + Violet/Cyan Edge
      const cyberSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.15, saturation: 2.6 })
        .tint({ r: 160, g: 40, b: 255 })
        .toBuffer();

      const cyberGlow = await sharp(baseBuf)
        .blur(12)
        .tint({ r: 0, g: 240, b: 255 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: cyberGlow, left: 0, top: 0, blend: "screen" },
          { input: cyberSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "fire": {
      // Blazing Magma Heat Flare
      const fireSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.25, saturation: 2.6 })
        .tint({ r: 255, g: 75, b: 0 })
        .toBuffer();

      const fireGlow = await sharp(baseBuf)
        .blur(14)
        .tint({ r: 255, g: 50, b: 0 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: fireGlow, left: 0, top: 0, blend: "screen" },
          { input: fireSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "ice": {
      // Arctic Frost Crystals Deep Cyan-Blue
      const iceSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.2, saturation: 1.8 })
        .tint({ r: 110, g: 220, b: 255 })
        .toBuffer();

      const iceGlow = await sharp(baseBuf)
        .blur(12)
        .tint({ r: 80, g: 200, b: 255 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: iceGlow, left: 0, top: 0, blend: "screen" },
          { input: iceSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "kawaii": {
      // Sweet Sakura Blossom Pastel Pink Glow
      const pinkSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.15, saturation: 1.7 })
        .tint({ r: 255, g: 160, b: 210 })
        .toBuffer();

      const pinkGlow = await sharp(baseBuf)
        .blur(10)
        .tint({ r: 255, g: 190, b: 230 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: pinkGlow, left: 0, top: 0, blend: "screen" },
          { input: pinkSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "pixelate": {
      // Chunky 8-Bit Retro Arcade Pixelation
      const tiny = await sharp(baseBuf).resize(48, 48, { kernel: "nearest" }).toBuffer();
      const pixelated = await sharp(tiny)
        .resize(SIZE, SIZE, { kernel: "nearest" })
        .toBuffer();

      return await sharp(pixelated)
        .modulate({ saturation: 1.3, brightness: 1.05 })
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "outline": {
      // Bold Die-Cut White Sticker Outline with Drop Shadow
      const dropShadow = await sharp(baseBuf)
        .blur(8)
        .tint({ r: 0, g: 0, b: 0 })
        .toBuffer();

      const whiteBorder = await sharp(baseBuf)
        .blur(5)
        .tint({ r: 255, g: 255, b: 255 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: dropShadow, left: 6, top: 8 },
          { input: whiteBorder, left: 0, top: 0 },
          { input: baseBuf, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "vintage": {
      // 90s Retro Film Nostalgic Sepia Fade
      const sepia = await sharp(baseBuf)
        .modulate({ brightness: 1.08, saturation: 0.55 })
        .tint({ r: 195, g: 155, b: 105 })
        .toBuffer();

      return await sharp(sepia)
        .gamma(1.1)
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "invert": {
      // Full Negative Cyber Spectrum
      const inverted = await sharp(baseBuf)
        .negate({ alpha: false })
        .modulate({ saturation: 1.5, brightness: 1.1 })
        .toBuffer();

      return await sharp(inverted)
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "gothic": {
      // Dark Moody Noir with Deep Crimson Shadows
      const gothicSubject = await sharp(baseBuf)
        .grayscale()
        .modulate({ brightness: 0.75 })
        .tint({ r: 80, g: 30, b: 110 })
        .toBuffer();

      return await sharp(gothicSubject)
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "lightning": {
      // High Voltage Electric Overcharge
      const boltSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.4, saturation: 1.6 })
        .tint({ r: 150, g: 205, b: 255 })
        .toBuffer();

      const electricGlow = await sharp(baseBuf)
        .blur(10)
        .tint({ r: 0, g: 180, b: 255 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: electricGlow, left: 0, top: 0, blend: "screen" },
          { input: boltSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "toxic": {
      // Biohazard Acid Slime Neon Green Glow
      const toxicSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.3, saturation: 3.0 })
        .tint({ r: 50, g: 255, b: 20 })
        .toBuffer();

      const toxicGlow = await sharp(baseBuf)
        .blur(14)
        .tint({ r: 0, g: 255, b: 70 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: toxicGlow, left: 0, top: 0, blend: "screen" },
          { input: toxicSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "vaporwave": {
      // 80s Aesthetic Vaporwave Magenta / Cyan Duo-Tone
      const synthSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.15, saturation: 2.2 })
        .tint({ r: 255, g: 20, b: 147 })
        .toBuffer();

      const tealGlow = await sharp(baseBuf)
        .blur(12)
        .tint({ r: 0, g: 255, b: 230 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: tealGlow, left: 0, top: 0, blend: "screen" },
          { input: synthSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "sepia": {
      // Authentic Warm Film Sepia
      const sepia = await sharp(baseBuf)
        .modulate({ brightness: 1.05, saturation: 0.7 })
        .tint({ r: 215, g: 165, b: 110 })
        .toBuffer();

      return await sharp(sepia)
        .gamma(1.05)
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "matrix": {
      // Cyber Terminal Digital Matrix Green
      const matrixSubject = await sharp(baseBuf)
        .grayscale()
        .linear(1.3, -20)
        .modulate({ brightness: 1.25 })
        .tint({ r: 0, g: 255, b: 65 })
        .toBuffer();

      const matrixGlow = await sharp(baseBuf)
        .blur(8)
        .tint({ r: 0, g: 200, b: 50 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: matrixGlow, left: 0, top: 0, blend: "screen" },
          { input: matrixSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "sunset": {
      // Golden Hour Warm Crimson & Orange Horizon
      const sunsetSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.2, saturation: 2.5 })
        .tint({ r: 255, g: 80, b: 40 })
        .toBuffer();

      const goldGlow = await sharp(baseBuf)
        .blur(14)
        .tint({ r: 255, g: 180, b: 0 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: goldGlow, left: 0, top: 0, blend: "screen" },
          { input: sunsetSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "cosmic": {
      // Galactic Deep Space Violet & Aurora Nebula
      const cosmicSubject = await sharp(baseBuf)
        .modulate({ brightness: 1.15, saturation: 2.4 })
        .tint({ r: 140, g: 0, b: 255 })
        .toBuffer();

      const auroraGlow = await sharp(baseBuf)
        .blur(14)
        .tint({ r: 0, g: 210, b: 255 })
        .toBuffer();

      return await sharp({
        create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      })
        .composite([
          { input: auroraGlow, left: 0, top: 0, blend: "screen" },
          { input: cosmicSubject, left: 0, top: 0 },
        ])
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "monochrome": {
      // Noir Ultra-Sharp Film Noir High Contrast
      const noir = await sharp(baseBuf)
        .grayscale()
        .linear(1.5, -30)
        .modulate({ brightness: 1.1 })
        .toBuffer();

      return await sharp(noir)
        .webp({ quality: 95 })
        .toBuffer();
    }

    case "deepfry": {
      // Classic Meme Deep-Fried Hyper-Saturated Crunchy Look
      const fried = await sharp(baseBuf)
        .modulate({ brightness: 1.35, saturation: 4.5 })
        .sharpen({ sigma: 4 })
        .tint({ r: 255, g: 150, b: 0 })
        .toBuffer();

      return await sharp(fried)
        .gamma(0.8)
        .webp({ quality: 95 })
        .toBuffer();
    }
  }
}

