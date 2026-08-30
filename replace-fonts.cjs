const fs = require('fs');
let content = fs.readFileSync('src/services/wrap-canvas.ts', 'utf-8');

content = content.replace(/ctx\.font = \"([^\d]+)(\d+)px\s+([^\"]+)\";/g, (match, prefix, size, family) => {
  let newSize = parseInt(size) + 6;
  let newFamily = family;
  
  if (family.includes('sans-serif')) {
    newFamily = family.replace('sans-serif', "'Noto Sans Devanagari', sans-serif");
  }
  if (family.includes('monospace')) {
    newFamily = family.replace('monospace', "'Noto Sans Devanagari', monospace");
  }
  
  return `ctx.font = "${prefix}${newSize}px ${newFamily}";`;
});

fs.writeFileSync('src/services/wrap-canvas.ts', content, 'utf-8');
console.log("Done updating fonts");
