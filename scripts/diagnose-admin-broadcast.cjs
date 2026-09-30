const fs = require('fs');

const adminHtml = fs.readFileSync('public/admin.html', 'utf8');

const idx = adminHtml.indexOf('id="bc-msg"');
console.log("=== bc-msg element ===");
if (idx !== -1) {
  console.log(adminHtml.substring(idx - 100, idx + 400));
}
