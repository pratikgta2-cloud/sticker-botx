import { VercelRequest, VercelResponse } from "@vercel/node";
import accessKeysHandler from "./access-keys.js";
import aiConsoleHandler from "./ai-console.js";
import broadcastLogsHandler from "./broadcast-logs.js";
import broadcastTriggerHandler from "./broadcast-trigger.js";
import broadcastDeleteHandler from "./broadcast-delete.js";
import consolidateStyleHandler from "./consolidate-style.js";
import fetchGroupLinkHandler from "./fetch-group-link.js";
import liveChatHandler from "./live-chat.js";
import logsHandler from "./logs.js";
import mediaProxyHandler from "./media-proxy.js";
import mediaUploadHandler from "./media-upload.js";
import memberManageHandler from "./member-manage.js";
import statsHandler from "./stats.js";
import syncBlocksHandler from "./sync-blocks.js";
import toggleBotHandler from "./toggle-bot.js";
import toggleUserHandler from "./toggle-user.js";
import usersHandler from "./users.js";

const routes: Record<string, (req: VercelRequest, res: VercelResponse) => any> = {
  "access-keys": accessKeysHandler,
  "ai-console": aiConsoleHandler,
  "broadcast-logs": broadcastLogsHandler,
  "broadcast-trigger": broadcastTriggerHandler,
  "broadcast-delete": broadcastDeleteHandler,
  "consolidate-style": consolidateStyleHandler,
  "fetch-group-link": fetchGroupLinkHandler,
  "live-chat": liveChatHandler,
  "logs": logsHandler,
  "media-proxy": mediaProxyHandler,
  "media-upload": mediaUploadHandler,
  "member-manage": memberManageHandler,
  "stats": statsHandler,
  "sync-blocks": syncBlocksHandler,
  "toggle-bot": toggleBotHandler,
  "toggle-user": toggleUserHandler,
  "users": usersHandler,
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const url = req.url || "";
  let endpoint = (req.query.endpoint as string) || "";

  if (!endpoint) {
    const match = url.match(/\/api\/admin\/([^\?\/]+)/);
    if (match) {
      endpoint = match[1];
    }
  }

  const routeHandler = routes[endpoint];
  if (routeHandler) {
    return routeHandler(req, res);
  }

  return res.status(404).json({ error: `Admin route '${endpoint}' not found` });
}
