import { Context, InputFile } from "grammy";

export interface QueueJob {
  id: string;
  userId: number;
  userName: string;
  commandName: string;
  run: () => Promise<any>;
  onQueued: (position: number) => Promise<any>;
}

interface InternalJob extends QueueJob {
  done: () => void;
}

class PackQueueManager {
  private queue: InternalJob[] = [];
  private isProcessing: boolean = false;
  private currentJob: InternalJob | null = null;

  public getQueueLength(): number {
    return this.queue.length + (this.isProcessing ? 1 : 0);
  }

  /**
   * Enqueues a job and returns a promise that resolves ONLY when that job
   * actually finishes running. This keeps the serverless webhook alive for
   * the entire pack-processing duration so background jobs are not frozen
   * after the HTTP response is sent.
   */
  public async enqueue(job: QueueJob): Promise<void> {
    return new Promise<void>((resolve) => {
      const internal: InternalJob = { ...job, done: resolve };
      if (!this.isProcessing) {
        this.isProcessing = true;
        this.currentJob = internal;
        this.executeJob(internal);
      } else {
        this.queue.push(internal);
        const position = this.queue.length;
        job.onQueued(position).catch((err) => {
          console.error(`[PackQueue] onQueued error for ${job.id}:`, err);
        });
      }
    });
  }

  private async executeJob(job: InternalJob): Promise<void> {
    try {
      await job.run();
    } catch (err) {
      console.error(`[PackQueue] Error executing job ${job.id}:`, err);
    } finally {
      job.done();
      this.processNext();
    }
  }

  private processNext(): void {
    if (this.queue.length > 0) {
      const nextJob = this.queue.shift()!;
      this.currentJob = nextJob;
      this.isProcessing = true;
      this.executeJob(nextJob);
    } else {
      this.currentJob = null;
      this.isProcessing = false;
    }
  }
}

export const packQueue = new PackQueueManager();

/**
 * Formats Telegram sticker pack title with bot username and @Pratik6252 branding
 * Ensures title never exceeds Telegram's 64 character hard limit.
 */
export function formatPackTitle(customTitle: string, botUsername: string): string {
  const brand = `@${botUsername}`;
  const cleanTitle = (customTitle || "Stickers").trim().replace(/\s+/g, " ");
  if (cleanTitle.toLowerCase().startsWith(brand.toLowerCase())) {
    return cleanTitle.slice(0, 64);
  }
  const full = `${brand} | ${cleanTitle}`;
  if (full.length <= 64) return full;
  const maxTitleLen = Math.max(10, 64 - brand.length - 4);
  return `${brand} | ${cleanTitle.slice(0, maxTitleLen)}...`.slice(0, 64);
}

/**
 * Uploads sticker file with automatic FloodWait / rate limit retry handling
 */
export async function uploadStickerWithRetry(
  ctx: Context,
  userId: number,
  format: "static" | "animated" | "video",
  file: InputFile,
  maxRetries = 3
): Promise<string> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await ctx.api.uploadStickerFile(userId, format, file);
      return res.file_id;
    } catch (err: any) {
      const msg = (err.message || "").toLowerCase();
      const desc = (err.description || "").toLowerCase();
      const isFlood = msg.includes("too many") || desc.includes("too many") || msg.includes("flood") || desc.includes("flood");
      const retryAfter = err.parameters?.retry_after || (attempt * 3);

      if (isFlood && attempt < maxRetries) {
        console.warn(`[UploadRetry] FloodWait hit. Waiting ${retryAfter + 1}s before retry ${attempt}/${maxRetries}...`);
        await new Promise((r) => setTimeout(r, (retryAfter + 1) * 1000));
        continue;
      }
      if (attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error("UPLOAD_FAILED");
}
