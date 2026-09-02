import { VercelRequest, VercelResponse } from "@vercel/node";
import aiConsoleHandler from "./_admin/ai-console.js";
import broadcastLogsHandler from "./_admin/broadcast-logs.js";
import broadcastTriggerHandler from "./_admin/broadcast-trigger.js";
import broadcastDeleteHandler from "./_admin/broadcast-delete.js";
import consolidateStyleHandler from "./_admin/consolidate-style.js";
import dbQueryHandler from "./_admin/db-query.js";
import dbDuplicateHandler from "./_admin/db-duplicate.js";
import fetchGroupLinkHandler from "./_admin/fetch-group-link.js";
import liveChatHandler from "./_admin/live-chat.js";
import logsHandler from "./_admin/logs.js";
import mediaProxyHandler from "./_admin/media-proxy.js";
import mediaUploadHandler from "./_admin/media-upload.js";
import statsHandler from "./_admin/stats.js";
import syncBlocksHandler from "./_admin/sync-blocks.js";
import toggleBotHandler from "./_admin/toggle-bot.js";
import toggleUserHandler from "./_admin/toggle-user.js";
import usersHandler from "./_admin/users.js";
import autoWrapHandler from "./_admin/auto-wrap.js";
import memberManageHandler from "./_admin/member-manage.js";
import ticketsHandler from "./_admin/tickets.js";
import ticketReplyHandler from "./_admin/ticket-reply.js";
import warnsHandler from "./_admin/warns.js";
import groupUpdateHandler from "./_admin/group-update.js";
import exportSecretsHandler from "./_admin/export-secrets.js";
import vercelQuotaHandler from "./_admin/vercel-quota.js";
import accessKeysHandler from "./_admin/access-keys.js";
import broadcastGenerateHandler from "./_admin/broadcast-generate.js";

const routes: Record<string, (req: VercelRequest, res: VercelResponse) => any> = {
  "access-keys": accessKeysHandler,
  "ai-console": aiConsoleHandler,
  "auto-wrap": autoWrapHandler,
  "broadcast-generate": broadcastGenerateHandler,
  "broadcast-logs": broadcastLogsHandler,
  "broadcast-trigger": broadcastTriggerHandler,
  "broadcast-delete": broadcastDeleteHandler,
  "consolidate-style": consolidateStyleHandler,
  "db-query": dbQueryHandler,
  "db-duplicate": dbDuplicateHandler,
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
  "tickets": ticketsHandler,
  "ticket-reply": ticketReplyHandler,
  "warns": warnsHandler,
  "group-update": groupUpdateHandler,
  "export-secrets": exportSecretsHandler,
  "vercel-quota": vercelQuotaHandler,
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
