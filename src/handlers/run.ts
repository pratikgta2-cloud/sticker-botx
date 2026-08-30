import { Context } from "grammy";
import vm from "vm";

const RUN_TIMEOUT_MS = 5000;
const MAX_OUTPUT_LENGTH = 2000;

export async function runHandler(ctx: Context) {
  const text = ctx.message?.text?.trim();
  if (!text) return;

  const code = text.split(/\s+/).slice(1).join(" ");
  if (!code) {
    await ctx.reply(
      "▶️ *Code Sandbox*\n\n" +
      "`/run <code>` — JS/TS code execute karo\n\n" +
      "Examples:\n" +
      "• `/run 2 + 2`\n" +
      "• `/run console.log('hello')`\n" +
      "• `/run [1,2,3].map(x => x * 2)`\n\n" +
      "⚠️ Max 5s timeout. Console.log output dikhega.",
      { parse_mode: "Markdown" }
    );
    return;
  }

  const statusMsg = await ctx.reply("▶️ Running code...");

  try {
    const result = await executeCode(code);
    await ctx.api.deleteMessage(ctx.chat!.id, statusMsg.message_id).catch(() => {});

    let output = "";
    if (result.logs.length > 0) {
      output = result.logs.join("\n");
    } else if (result.result !== undefined) {
      output = formatValue(result.result);
    } else {
      output = "(no output)";
    }

    if (output.length > MAX_OUTPUT_LENGTH) {
      output = output.slice(0, MAX_OUTPUT_LENGTH) + "\n... (truncated)";
    }

    const displayCode = code.length > 100 ? code.slice(0, 100) + "..." : code;

    await ctx.reply(
      `▶️ *Code*\n\`\`\`\n${escapeMarkdown(displayCode)}\n\`\`\`\n\n` +
      `📝 *Output*\n\`\`\`\n${escapeMarkdown(output)}\n\`\`\``,
      { parse_mode: "Markdown" }
    );
  } catch (err: any) {
    console.error("[Run] Error:", err.message);
    try {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        statusMsg.message_id,
        `❌ Error: ${err.message?.slice(0, 500) || "Execution failed"}`
      );
    } catch {}
  }
}

function escapeMarkdown(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/`/g, "\\`");
}

function formatValue(val: any): string {
  if (val === undefined) return "undefined";
  if (val === null) return "null";
  if (typeof val === "string") return val;
  if (typeof val === "function") return `[Function: ${val.name || "anonymous"}]`;
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

async function executeCode(code: string): Promise<{ result: any; logs: string[] }> {
  return new Promise((resolve, reject) => {
    const logs: string[] = [];
    const sandbox = {
      console: {
        log: (...args: any[]) => logs.push(args.map(formatValue).join(" ")),
        error: (...args: any[]) => logs.push("[error] " + args.map(formatValue).join(" ")),
        warn: (...args: any[]) => logs.push("[warn] " + args.map(formatValue).join(" ")),
        info: (...args: any[]) => logs.push(args.map(formatValue).join(" ")),
      },
      Math,
      Date,
      JSON,
      Array,
      Object,
      String,
      Number,
      Boolean,
      RegExp,
      Map,
      Set,
      Promise,
      setTimeout: undefined as any,
      setInterval: undefined as any,
      fetch: undefined as any,
      Buffer: undefined as any,
    };

    const context = vm.createContext(sandbox);

    const timeout = setTimeout(() => {
      reject(new Error("⏰ Time limit exceeded (5s)"));
    }, RUN_TIMEOUT_MS);

    try {
      // Wrap in async IIFE to support await
      const wrappedCode = `(async () => { ${code} })()`;
      const script = new vm.Script(wrappedCode, { filename: "user-code.js" });

      const result = script.runInContext(context, {
        timeout: RUN_TIMEOUT_MS - 500,
      });

      // If result is a promise, wait for it
      if (result && typeof (result as any).then === "function") {
        (result as Promise<any>)
          .then((resolved) => {
            clearTimeout(timeout);
            resolve({ result: resolved, logs });
          })
          .catch((err: any) => {
            clearTimeout(timeout);
            reject(new Error(err?.message || "Promise rejected"));
          });
      } else {
        clearTimeout(timeout);
        resolve({ result, logs });
      }
    } catch (err: any) {
      clearTimeout(timeout);
      reject(new Error(err.message || "Execution failed"));
    }
  });
}
