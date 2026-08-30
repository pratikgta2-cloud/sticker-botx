const fs = require('fs');
let content = fs.readFileSync('src/services/wrap-canvas.ts', 'utf-8');

content = content.replace(/'Outfit', sans-serif/g, "'Outfit', 'Noto Sans Devanagari', sans-serif");
content = content.replace(/'Inter', sans-serif/g, "'Inter', 'Noto Sans Devanagari', sans-serif");
content = content.replace(/'Fira Code', monospace/g, "'Fira Code', 'Noto Sans Devanagari', monospace");

content = content.replace(/'Noto Sans Devanagari', 'Noto Sans Devanagari'/g, "'Noto Sans Devanagari'");

content = content.replace(/(\d{2})px/g, (match, size) => {
  let s = parseInt(size);
  if (s < 40) s += 4;
  return s + 'px';
});

fs.writeFileSync('src/services/wrap-canvas.ts', content, 'utf-8');
console.log('Fonts updated successfully');
