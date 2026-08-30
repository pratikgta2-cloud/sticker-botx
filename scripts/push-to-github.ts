import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

async function pushCleanRepo() {
  const gitExe = "C:\\Users\\prati\\.mingit\\cmd\\git.exe";
  const token = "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";
  const repoUrl = `https://${token}@github.com/pratikgta2-cloud/sticker-botx.git`;

  console.log("1. Re-initializing fresh lightweight Git tree...");
  if (fs.existsSync(".git")) {
    fs.rmSync(".git", { recursive: true, force: true });
  }

  execSync(`"${gitExe}" init -b main`, { stdio: "inherit" });
  execSync(`"${gitExe}" config user.name "pratikgta2-cloud"`, { stdio: "inherit" });
  execSync(`"${gitExe}" config user.email "pratikgta2@users.noreply.github.com"`, { stdio: "inherit" });

  console.log("2. Adding files (ignoring node_modules, .vercel, and heavy zip archives)...");
  execSync(`"${gitExe}" add .`, { stdio: "inherit" });
  execSync(`"${gitExe}" commit -m "feat: complete paw paw bot with render 24/7 cloud deploy and backups"`, { stdio: "inherit" });

  console.log("3. Connecting remote origin...");
  execSync(`"${gitExe}" remote add origin ${repoUrl}`, { stdio: "inherit" });

  console.log("4. Pushing directly to GitHub (main branch)...");
  const pushOutput = execSync(`"${gitExe}" push -u origin main --force`, { encoding: "utf-8", stdio: "pipe" });
  console.log(pushOutput);

  // Sanitize remote URL
  execSync(`"${gitExe}" remote set-url origin https://github.com/pratikgta2-cloud/sticker-botx.git`, { stdio: "pipe" });

  console.log("\n=========================================");
  console.log("🎉 SUCCESS: ALL FILES PUSHED TO GITHUB! 🚀");
  console.log("Repository: https://github.com/pratikgta2-cloud/sticker-botx");
  console.log("=========================================");
}

pushCleanRepo().catch((err) => {
  console.error("Push failed:", err.message);
  process.exit(1);
});
