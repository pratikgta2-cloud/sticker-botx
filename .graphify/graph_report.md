# Graph Report

**Nodes:** 2763 | **Edges:** 18971 | **Communities:** 255 | **Modularity:** 0.478

_Built by graphify v0.8.0._

## Communities

- **Handlers** (1049 nodes, cohesion 0.85)
- **bot.ts** (231 nodes, cohesion 0.47)
- **max** (208 nodes, cohesion 0.67)
- **text-sticker.ts** (111 nodes, cohesion 0.49)
- **applyFxFilter()** (63 nodes, cohesion 0.64)
- **text** (49 nodes, cohesion 0.64)
- **application/json** (43 nodes, cohesion 0.32)
- **sticker-scaler.ts** (42 nodes, cohesion 0.44)
- **genre-catalog.ts** (39 nodes, cohesion 0.88)
- **roast-genres.ts** (39 nodes, cohesion 0.90)

... and 245 more communities (see the MCP list_communities tool).

## Key Files

- **api/webhook.ts** (2603 edge endpoints)
- **src/services/anim-particles.ts** (1430 edge endpoints)
- **docs/waifu-bot-all-in-one.md** (1223 edge endpoints)
- **src/services/text-sticker.ts** (1158 edge endpoints)
- **api/_admin/ai-console.ts** (1098 edge endpoints)
- **src/bot.ts** (1069 edge endpoints)
- **src/db/index.ts** (1062 edge endpoints)
- **src/services/faceswap-engine.ts** (929 edge endpoints)
- **api/chat.ts** (816 edge endpoints)
- **api/_admin/live-chat.ts** (795 edge endpoints)

## Hub Nodes (God Nodes)

- **Handlers** (degree: 1194, community: Handlers)
- **renderLine()** (degree: 507, community: renderLine())
- **applyFxFilter()** (degree: 247, community: applyFxFilter())
- **drawQuote()** (degree: 222, community: drawQuote())
- **shape()** (degree: 216, community: max)
- **sharp** (degree: 205, community: applyFxFilter())
- **generateQuote()** (degree: 198, community: max)
- **modPanelCallbackHandler()** (degree: 185, community: Handlers)
- **chatbotMiddleware()** (degree: 177, community: Handlers)
- **generateGroupStatsImage()** (degree: 146, community: renderLine())

## Surprising Connections

Top 25 of the cross-community edges, ranked by novelty (bigger, more cohesive communities joined by fewer edges score higher):

- **parseShrink()** -> **max** (calls) [bot.ts -> max] (score: 104.00)
- **parseShrink()** -> **min** (calls) [bot.ts -> max] (score: 104.00)
- **test-stats-render.ts** -> **dotenv/config** (references) [sticker-scaler.ts -> text-sticker.ts] (score: 42.00)
- **chat.ts** -> **vercel_node** (imports) [text-sticker.ts -> vercel_node] (score: 38.00)
- **router.ts** -> **Handlers** (contains) [router.ts -> Handlers] (score: 32.00)
- **router.ts** -> **vercel_node** (imports) [router.ts -> vercel_node] (score: 32.00)
- **bot.ts** -> **broadcast-delete** (references) [bot.ts -> router.ts] (score: 32.00)
- **meme-maker.ts** -> **utils_emoji_text_js** (imports) [meme-maker.ts -> text-sticker.ts] (score: 25.00)
- **stats-canvas.ts** -> **en-US** (references) [renderLine() -> bot.ts] (score: 23.00)
- **emoji-sticker.ts** -> **utils_font_loader_js** (imports) [text-sticker.ts -> application/json] (score: 21.50)
- **text-sticker.ts** -> **utils_font_loader_js** (imports) [text-sticker.ts -> application/json] (score: 21.50)
- **anim-source.ts** -> **sourceIndexFor()** (contains) [sticker-scaler.ts -> max] (score: 21.00)
- **quotly-renderer.ts** -> **fs** (imports) [max -> sticker-scaler.ts] (score: 21.00)
- **ani.ts** -> **sharp** (imports) [ani.ts -> applyFxFilter()] (score: 20.00)
- **ani.ts** -> **FFMPEG_BINARY_NOT_FOUND** (references) [ani.ts -> sticker-scaler.ts] (score: 20.00)
- **stats-canvas.ts** -> **wrap_canvas_js** (imports) [renderLine() -> wrap-analytics.ts] (score: 20.00)
- **wrap-analytics.ts** -> **db_index_js** (imports) [wrap-analytics.ts -> bot.ts] (score: 20.00)
- **roast-genres.ts** -> **describeGenre()** (contains) [roast-genres.ts -> Handlers] (score: 19.50)
- **roast-genres.ts** -> **pickRoastGenre()** (contains) [roast-genres.ts -> Handlers] (score: 19.50)
- **roast-genres.ts** -> **auto-driver** (references) [roast-genres.ts -> genre-catalog.ts] (score: 19.50)
- **roast-genres.ts** -> **news-anchor** (references) [roast-genres.ts -> genre-catalog.ts] (score: 19.50)
- **drawVoiceRow()** -> **round** (calls) [drawQuote() -> applyFxFilter()] (score: 19.00)
- **emoji-text-fallback.ts** -> **sharp** (imports) [text-sticker.ts -> applyFxFilter()] (score: 15.75)
- **emoji-text-fallback.ts** -> **processStickerImage()** (contains) [text-sticker.ts -> applyFxFilter()] (score: 15.75)
- **generateEmojiFromText()** -> **processStickerImage()** (calls) [text-sticker.ts -> applyFxFilter()] (score: 15.75)

## Merged Duplicates

211 near-duplicate node(s) merged into canonical entities.

## Suggested Questions

- Why does Handlers have 1194 connections — shared core or coupling problem?
- parseShrink() calls max crosses a community boundary - intentional or accidental coupling?
- Is src/types/runes.d.ts still used? Nothing in the graph references it.
- What are the responsibilities of the 255 communities?
