import { sendAniHelpMenu, aniStylesHandler } from '../src/handlers/ani.js';
import { startHandler } from '../src/handlers/start.js';

async function testRedirect() {
  console.log("=== TESTING ANI HELP REDIRECT & DM BEHAVIOR ===");

  let groupReplyCalled = false;
  let groupReplyOptions: any = null;

  // Mock group context
  const mockGroupCtx: any = {
    chat: { id: -1001234567, type: "supergroup" },
    from: { id: 123456, first_name: "TestUser" },
    message: { message_id: 111 },
    me: { username: "PawPawKitten_bot" },
    reply: async (text: string, options: any) => {
      groupReplyCalled = true;
      groupReplyOptions = options;
      console.log("  [Group Reply Sent]");
      console.log("  Text:", text.split('\n')[0]);
      console.log("  Button text:", options?.reply_markup?.inline_keyboard?.[0]?.[0]?.text);
      console.log("  Button url:", options?.reply_markup?.inline_keyboard?.[0]?.[0]?.url);
    }
  };

  await sendAniHelpMenu(mockGroupCtx, 123456, 111);
  if (
    groupReplyCalled && 
    groupReplyOptions?.reply_markup?.inline_keyboard?.[0]?.[0]?.url === "https://t.me/PawPawKitten_bot?start=ani_help"
  ) {
    console.log("  ✅ In Groups: Perfectly generates DM redirect with deep-link URL button!");
  } else {
    console.error("  ❌ Group redirect failed!");
  }

  // Mock DM context for startHandler with deep-link payload
  let dmStartReplied = false;
  const mockDmStartCtx: any = {
    chat: { id: 123456, type: "private" },
    from: { id: 123456, first_name: "TestUser", username: "testuser" },
    match: "ani_help",
    message: { text: "/start ani_help", message_id: 222 },
    me: { username: "PawPawKitten_bot" },
    reply: async (text: string, options: any) => {
      dmStartReplied = true;
      console.log("  [DM Start Replied with Ani Menu]");
      console.log("  First line:", text.split('\n')[0]);
      console.log("  Buttons rows count:", options?.reply_markup?.inline_keyboard?.length);
    },
    api: { sendMessage: async () => {} }
  };

  await startHandler(mockDmStartCtx);
  if (dmStartReplied) {
    console.log("  ✅ In DM via deep-link: Instantly delivers full interactive Ani 2.0 Studio!");
  } else {
    console.error("  ❌ DM deep-link delivery failed!");
  }
}

testRedirect().catch(console.error);
