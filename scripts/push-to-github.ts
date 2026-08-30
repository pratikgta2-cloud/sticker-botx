import { execSync } from "child_process";

/**
 * Push changes to GitHub repository
 * Usage: GITHUB_TOKEN=ghp_xxx npx tsx scripts/push-to-github.ts
 */
async function pushToGitHub() {
  const gitExe = "C:\\Users\\prati\\.mingit\\cmd\\git.exe";
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  
  if (!token) {
    console.log("Usage: Set GITHUB_TOKEN environment variable to push to private repo.");
    return;
  }

  const repoUrl = `https://${token}@github.com/pratikgta2-cloud/sticker-botx.git`;
  execSync(`"${gitExe}" push "${repoUrl}" main --progress`, { stdio: "inherit" });
  console.log("✅ Pushed successfully!");
}

pushToGitHub().catch(console.error);
