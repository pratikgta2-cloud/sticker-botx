import 'dotenv/config';
import { buildAnimSpec } from '../src/services/anim-spec.js';

async function testFaithful() {
  console.log("=== TESTING PROMPT FAITHFULNESS ===");

  const testPrompts = [
    "spin fast",
    "bounce with fire",
    "rotate360",
    "hilao",
  ];

  for (const p of testPrompts) {
    const { spec, source } = await buildAnimSpec(p);
    console.log(`\nPrompt: "${p}" [source: ${source}]`);
    console.log(`  Motions:`, spec.motion.map(m => `${m.type} (spd ${m.speed})`).join(', '));
    console.log(`  Deform:`, spec.deform.type);
    console.log(`  Color:`, spec.color.type);
    console.log(`  Background:`, spec.scene.background);
    console.log(`  Effects:`, spec.effects.map(e => e.type).join(', ') || 'none');
    console.log(`  Particles:`, spec.particles.type === 'none' ? 'none' : `${spec.particles.type} (${spec.particles.behavior})`);

    if (spec.scene.background !== 'none') {
      console.warn(`  ⚠️ Warning: Unexpected background on simple prompt!`);
    } else {
      console.log(`  ✅ Clean transparent background preserved.`);
    }
  }
}

testFaithful().catch(console.error);
