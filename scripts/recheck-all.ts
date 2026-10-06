import 'dotenv/config';
import { buildReasonedSpec } from '../src/services/anim-reasoning.js';
import { defaultSpec } from '../src/services/anim-spec.js';
import { getAniMainMenu, getAniStylesMenu, getAniEmojiMenu, getAniRemixMenu, getAniFavsMenu, getAniQualityMenu } from '../src/handlers/ani.js';
import { STYLE_LABELS, generateTextSticker, generateTextStickerPack, StyleType } from '../src/services/text-sticker.js';
import { ensureEmojiParticleLoaded } from '../src/services/anim-particles.js';

async function main() {
  console.log('=== STARTING COMPREHENSIVE RECHECK ===\n');
  let allPassed = true;

  // 1. Recheck Txt 2.0 Styles
  console.log('[1/4] Rechecking Txt 2.0 Styles...');
  try {
    console.log(`  Total text styles registered: ${STYLE_LABELS.length}`);
    const newStylesToCheck = [
      'hologram', 'liquid_chrome_v2', 'embroidery', 'graffiti_spray', 
      'newspaper_clip', 'typewriter', 'stamp', 'ransom_note', 'chalk_board', 
      'woodburn', 'neon_sign_v2', 'terminal', 'blueprint', 'manga_scream', 
      'bollywood_poster', 'desi_truck', 'mosaic', 'smoke_text', 'diamond_plate', 
      'stained_glass', 'aurora', 'sand_writing', 'ice_cream_drip', 'pixel_retro', 
      'circuit_board', 'vaporwave_v2', 'gold_foil_v2', 'neon_3d', 'sakura_text', 'lava_glow'
    ];
    
    const missingStyles = newStylesToCheck.filter(s => !STYLE_LABELS.includes(s as StyleType));
    if (missingStyles.length > 0) {
      console.error(`  ❌ Missing 2.0 styles: ${missingStyles.join(', ')}`);
      allPassed = false;
    } else {
      console.log(`  ✅ All 30 new Txt 2.0 styles are properly registered in STYLE_LABELS.`);
    }

    // Test render a sample 2.0 style
    const sampleBuffer = await generateTextSticker('TEST 2.0', 'bollywood_poster');
    if (sampleBuffer && sampleBuffer.length > 1000) {
      console.log(`  ✅ Rendered sample 'bollywood_poster' (${sampleBuffer.length} bytes WebP).`);
    } else {
      console.error(`  ❌ Failed to render 'bollywood_poster'.`);
      allPassed = false;
    }

    // Test generateTextStickerPack
    const pack = await generateTextStickerPack('MAGIC', 4);
    console.log(`  ✅ Text Sticker Pack generated: ${pack.length} stickers.`);
    if (pack.length !== 4) {
      console.error(`  ❌ Pack count expected 4, got ${pack.length}`);
      allPassed = false;
    }
  } catch (err: any) {
    console.error(`  ❌ Txt 2.0 test failed:`, err.message);
    allPassed = false;
  }

  // 2. Recheck Ani 2.0 Help Menu & User Isolation
  console.log('\n[2/4] Rechecking Ani 2.0 Interactive Help Menus...');
  try {
    const testUserId = 987654321;
    const { text, keyboard } = getAniMainMenu(testUserId);
    console.log(`  Main Menu Buttons count: ${keyboard.inline_keyboard.length} rows.`);
    
    // Verify user isolation in callback_data
    let allButtonsIsolated = true;
    for (const row of keyboard.inline_keyboard) {
      for (const btn of row) {
        if ('callback_data' in btn && btn.callback_data) {
          if (!btn.callback_data.endsWith(`:${testUserId}`)) {
            console.error(`  ❌ Button callback_data missing user isolation: ${btn.callback_data}`);
            allButtonsIsolated = false;
          }
        }
      }
    }
    if (allButtonsIsolated) {
      console.log(`  ✅ All Main Menu buttons enforce user isolation (:${testUserId}).`);
    } else {
      allPassed = false;
    }

    // Check submenus
    const stylesMenu = getAniStylesMenu(testUserId);
    const emojiMenu = getAniEmojiMenu(testUserId);
    const remixMenu = getAniRemixMenu(testUserId);
    const favsMenu = getAniFavsMenu(testUserId);
    const qualityMenu = getAniQualityMenu(testUserId);

    if (stylesMenu?.keyboard && emojiMenu?.keyboard && remixMenu?.keyboard && favsMenu?.keyboard && qualityMenu?.keyboard) {
      console.log(`  ✅ All 5 interactive submenus generate valid InlineKeyboard markups.`);
    } else {
      console.error(`  ❌ One or more submenus failed to generate.`);
      allPassed = false;
    }
  } catch (err: any) {
    console.error(`  ❌ Ani Help Menu test failed:`, err.message);
    allPassed = false;
  }

  // 3. Recheck Ani 2.0 Emoji Atlas & Particle Engine
  console.log('\n[3/4] Rechecking Ani 2.0 Emoji Atlas Prewarming...');
  try {
    await ensureEmojiParticleLoaded('🏀');
    await ensureEmojiParticleLoaded('🔥');
    await ensureEmojiParticleLoaded('⚡');
    console.log(`  ✅ Emoji particle prewarming completed without error for 🏀, 🔥, ⚡.`);
  } catch (err: any) {
    console.error(`  ❌ Emoji particle prewarm failed:`, err.message);
    allPassed = false;
  }

  // 4. Recheck Ani Reasoning Model
  console.log('\n[4/4] Rechecking Ani Reasoning Engine (openai/gpt-oss-120b / qwen3.8-27b)...');
  try {
    const startTime = Date.now();
    const result = await buildReasonedSpec('cyberpunk neon samurai swinging blade with sparks', defaultSpec());
    const elapsed = Date.now() - startTime;
    console.log(`  Reasoning call finished in ${elapsed}ms.`);
    console.log(`  Source: ${result.source}`);
    console.log(`  Intent / Reasoning: "${result.intent}"`);
    console.log(`  Output Spec Motions: ${JSON.stringify(result.spec.motion)}`);
    console.log(`  Output Spec Effects: ${JSON.stringify(result.spec.effects)}`);
    console.log(`  Output Spec Particles: ${JSON.stringify(result.spec.particles)}`);
    
    if (result.source === 'reasoning' && result.spec.motion && result.spec.motion.length > 0) {
      console.log(`  ✅ Ani reasoning engine produced a valid, detailed AnimSpec!`);
    } else {
      console.error(`  ❌ Ani reasoning failed to return valid reasoning spec.`);
      allPassed = false;
    }
  } catch (err: any) {
    console.error(`  ❌ Ani reasoning failed:`, err.message);
    allPassed = false;
  }

  console.log('\n=== FINAL RECHECK RESULT ===');
  if (allPassed) {
    console.log('🎉 ALL CHECKS PASSED SUCCESSFULLY!');
  } else {
    console.log('⚠️ SOME CHECKS FAILED! Review errors above.');
  }
}

main().catch(console.error);
