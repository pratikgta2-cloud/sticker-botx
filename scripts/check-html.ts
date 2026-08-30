import fs from "fs";

const html = fs.readFileSync("public/admin.html", "utf-8");

// Simple tag balance checker for div, aside, nav, script
const tags = ["div", "aside", "nav", "table", "tbody", "thead", "tr", "th", "td", "script"];

for (const t of tags) {
  const openCount = (html.match(new RegExp(`<${t}[\\s>]`, "gi")) || []).length;
  const closeCount = (html.match(new RegExp(`</${t}>`, "gi")) || []).length;
  console.log(`Tag <${t}>: Open = ${openCount}, Close = ${closeCount}, Diff = ${openCount - closeCount}`);
}
