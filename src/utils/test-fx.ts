import sharp from "sharp";

async function testFx() {
  const sampleBuf = await sharp({
    create: { width: 512, height: 512, channels: 4, background: { r: 255, g: 100, b: 50, alpha: 1 } }
  }).png().toBuffer();

  const filters = ["glitch", "neon", "invert", "pixelate", "vintage", "gold", "cyber", "outline"];

  for (const f of filters) {
    try {
      const SIZE = 512;
      const baseBuf = await sharp(sampleBuf)
        .resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .toBuffer();

      let result: Buffer;

      if (f === "glitch") {
        const redOffset = await sharp(baseBuf)
          .tint({ r: 255, g: 0, b: 100 })
          .toBuffer();

        const cyanOffset = await sharp(baseBuf)
          .tint({ r: 0, g: 255, b: 255 })
          .toBuffer();

        result = await sharp({
          create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
        })
          .composite([
            { input: redOffset, left: -8, top: -4 },
            { input: cyanOffset, left: 8, top: 4 },
            { input: baseBuf, left: 0, top: 0 },
          ])
          .webp({ quality: 90 })
          .toBuffer();
      } else if (f === "neon") {
        const bright = await sharp(baseBuf)
          .modulate({ brightness: 1.3, saturation: 2.5 })
          .tint({ r: 255, g: 0, b: 220 })
          .toBuffer();

        result = await sharp(bright)
          .blur(1)
          .webp({ quality: 95 })
          .toBuffer();
      } else if (f === "pixelate") {
        const tiny = await sharp(baseBuf).resize(64, 64, { kernel: "nearest" }).toBuffer();
        result = await sharp(tiny)
          .resize(SIZE, SIZE, { kernel: "nearest" })
          .webp({ quality: 95 })
          .toBuffer();
      } else if (f === "invert") {
        result = await sharp(baseBuf)
          .negate({ alpha: false })
          .webp({ quality: 95 })
          .toBuffer();
      } else if (f === "vintage") {
        result = await sharp(baseBuf)
          .modulate({ brightness: 1.05, saturation: 0.8 })
          .tint({ r: 230, g: 190, b: 140 })
          .webp({ quality: 95 })
          .toBuffer();
      } else if (f === "gold") {
        result = await sharp(baseBuf)
          .modulate({ brightness: 1.1, saturation: 1.8 })
          .tint({ r: 255, g: 215, b: 0 })
          .toBuffer();
      } else if (f === "cyber") {
        result = await sharp(baseBuf)
          .modulate({ brightness: 1.15, saturation: 2.0 })
          .tint({ r: 0, g: 240, b: 255 })
          .toBuffer();
      } else {
        const whiteBorder = await sharp(baseBuf)
          .blur(3)
          .tint({ r: 255, g: 255, b: 255 })
          .toBuffer();

        result = await sharp({
          create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
        })
          .composite([
            { input: whiteBorder, left: 0, top: 0 },
            { input: baseBuf, left: 0, top: 0 }
          ])
          .webp({ quality: 95 })
          .toBuffer();
      }

      console.log(`Filter [${f}] OK! Output size: ${result.length} bytes`);
    } catch (e) {
      console.error(`Filter [${f}] FAILED:`, e);
    }
  }
}

testFx();
