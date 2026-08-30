import sharp from "sharp";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { loadAllFonts } from "../utils/font-loader.js";

let createCanvas: any, loadImage: any;
try {
  const canvas = await import("canvas");
  createCanvas = canvas.createCanvas;
  loadImage = canvas.loadImage;
} catch {
  createCanvas = () => { throw new Error("canvas module not available"); };
  loadImage = () => { throw new Error("canvas module not available"); };
}

loadAllFonts().catch(() => {});

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Applies a beautiful old-style sepia/vintage filter using sharp.
 */
async function processSepiaPhoto(imageBuffer: Buffer, width: number, height: number): Promise<Buffer> {
  return sharp(imageBuffer)
    .resize(width, height, { fit: "cover" })
    .grayscale()
    .tint({ r: 125, g: 90, b: 55 }) // Warm vintage sepia tint
    .png()
    .toBuffer();
}

export async function generateWantedPoster(imageBuffer: Buffer, name: string): Promise<Buffer> {
  const WIDTH = 600;
  const HEIGHT = 800;
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");

  // Draw old paper parchment background
  ctx.fillStyle = "#edd9b4"; // Parchment yellow/beige
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Draw double borders
  ctx.strokeStyle = "#402b17"; // Dark brown wood/ink color
  ctx.lineWidth = 6;
  ctx.strokeRect(15, 15, WIDTH - 30, HEIGHT - 30);

  ctx.lineWidth = 2;
  ctx.strokeRect(25, 25, WIDTH - 50, HEIGHT - 50);

  // Draw top "WANTED" banner
  ctx.fillStyle = "#402b17";
  ctx.font = 'bold 85px "SuezOne", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("WANTED", WIDTH / 2, 40);

  // "DEAD OR ALIVE" text
  ctx.font = 'bold 28px "SuezOne", sans-serif';
  ctx.fillText("DEAD OR ALIVE", WIDTH / 2, 130);

  // Photo frame coordinates
  const frameX = 90;
  const frameY = 180;
  const frameSize = 420;

  // Draw photo frame box
  ctx.strokeStyle = "#402b17";
  ctx.lineWidth = 5;
  ctx.strokeRect(frameX, frameY, frameSize, frameSize);

  // Process user image into sepia and load it
  try {
    const sepiaBuffer = await processSepiaPhoto(imageBuffer, frameSize - 10, frameSize - 10);
    const photo = await loadImage(sepiaBuffer);
    ctx.drawImage(photo, frameX + 5, frameY + 5);
  } catch (err) {
    console.error("Failed to load and overlay photo in wanted poster:", err);
    // Draw placeholder box if image fails
    ctx.fillStyle = "#d4be98";
    ctx.fillRect(frameX + 5, frameY + 5, frameSize - 10, frameSize - 10);
    ctx.fillStyle = "#402b17";
    ctx.font = 'bold 24px "SuezOne", sans-serif';
    ctx.textBaseline = "middle";
    ctx.fillText("PHOTO MISSING", WIDTH / 2, frameY + frameSize / 2);
  }

  // Draw name below photo
  ctx.fillStyle = "#402b17";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = 'bold 45px "SuezOne", sans-serif';
  const cleanName = name.toUpperCase().substring(0, 15);
  ctx.fillText(cleanName, WIDTH / 2, 620);

  // Random reward amount
  const randomReward = Math.floor(Math.random() * 450 + 50) * 1000;
  ctx.font = 'bold 36px "SuezOne", sans-serif';
  ctx.fillText(`REWARD $${randomReward.toLocaleString()}`, WIDTH / 2, 695);

  return canvas.toBuffer("image/png");
}
