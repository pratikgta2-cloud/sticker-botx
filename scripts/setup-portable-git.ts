import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

async function setupGit() {
  const targetDir = path.join(process.env.USERPROFILE || "C:\\Users\\prati", ".mingit");
  const gitExe = path.join(targetDir, "cmd", "git.exe");

  if (fs.existsSync(gitExe)) {
    console.log("✅ Portable Git already installed at:", gitExe);
    return gitExe;
  }

  console.log("📥 Downloading official Portable MinGit (no admin required)...");
  const url = "https://github.com/git-for-windows/git/releases/download/v2.47.1.windows.1/MinGit-2.47.1-64-bit.zip";
  const zipPath = path.join(process.env.TEMP || "C:\\temp", "mingit.zip");

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.statusText}`);
  const arrayBuffer = await res.arrayBuffer();
  fs.writeFileSync(zipPath, Buffer.from(arrayBuffer));
  console.log(`✅ Downloaded ${(arrayBuffer.byteLength / 1024 / 1024).toFixed(2)} MB`);

  console.log("📦 Extracting MinGit to:", targetDir);
  fs.mkdirSync(targetDir, { recursive: true });
  
  const psCmd = `powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${targetDir}' -Force"`;
  execSync(psCmd, { stdio: "inherit" });

  if (fs.existsSync(gitExe)) {
    console.log("🎉 Git is ready! Location:", gitExe);
    return gitExe;
  } else {
    throw new Error("Git extraction failed: git.exe not found.");
  }
}

setupGit().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
