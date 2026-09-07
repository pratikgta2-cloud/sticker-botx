import { keywordSpec, describeSpec } from "../src/services/anim-spec.js";
import { buildSubjectTrack } from "../src/services/anim-presets.js";
import { sampleKeys } from "../src/services/anim-ir.js";

const inputs = [
  "mirror left",
  "mirror right",
  "mirror up",
  "mirror down",
  "aaina upar neeche",
  "rotate360",
  "360 degree",
  "poora ghumao",
  "rotate360 slow ulta",
  "mirror left with fire",
  "spin fast",
  "spin",
];

for (const input of inputs) {
  const spec = keywordSpec(input);
  const track = buildSubjectTrack(spec.motion, true);
  const t0 = sampleKeys(track, 0);
  const tHalf = sampleKeys(track, 0.5);
  const t1 = sampleKeys(track, 0.999);
  console.log(`"${input}" -> ${describeSpec(spec)}`);
  console.log(`   motion=${JSON.stringify(spec.motion)}`);
  console.log(`   t=0 rot=${t0.rot.toFixed(1)} sx=${t0.scaleX.toFixed(2)} sy=${t0.scaleY.toFixed(2)}`);
  console.log(`   t=0.5 rot=${tHalf.rot.toFixed(1)} sx=${tHalf.scaleX.toFixed(2)} sy=${tHalf.scaleY.toFixed(2)}`);
  console.log(`   t=1 rot=${t1.rot.toFixed(1)} sx=${t1.scaleX.toFixed(2)} sy=${t1.scaleY.toFixed(2)}`);
}
