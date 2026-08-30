import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

async function createBackup() {
  console.log("📦 Creating full project backup archive...");

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupZipName = `paw-paw-bot-backup-${timestamp.slice(0, 10)}.zip`;
  const latestBackupZip = `paw-paw-bot-latest-backup.zip`;

  // PowerShell Compress-Archive command excluding node_modules and existing zips
  const excludeItems = ["node_modules", ".vercel", "dist", ".git", ".code-review-graph", "graphify-out"];
  
  const rootDir = process.cwd();
  const allEntries = fs.readdirSync(rootDir);
  const itemsToInclude = allEntries.filter(entry => {
    if (excludeItems.includes(entry)) return false;
    if (entry.endsWith(".zip") && entry !== "quote-api.zip" && entry !== "quote-api-clean.zip") return false;
    return true;
  });

  console.log("Including items in backup:", itemsToInclude);

  // Use powershell to create zip
  const filesList = itemsToInclude.map(i => `'${i}'`).join(", ");
  const psCmd = `powershell -Command "Compress-Archive -Path ${filesList} -DestinationPath '${latestBackupZip}' -Force"`;
  
  console.log("Compressing files into:", latestBackupZip);
  execSync(psCmd, { stdio: "inherit" });

  // Also make a copy with the dated name
  fs.copyFileSync(latestBackupZip, backupZipName);

  const stats = fs.statSync(latestBackupZip);
  console.log(`\n✅ Full Backup Archive successfully created!`);
  console.log(`📁 File: ${latestBackupZip} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`📁 Dated Copy: ${backupZipName}`);
}

createBackup().catch(err => {
  console.error("Backup failed:", err);
  process.exit(1);
});
