import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Connect, type Plugin } from "vite";
import { createAppointmentsHandler } from "../../api/analytics/appointments.ts";
import { appointmentsApiPath, zandaRefreshHeader } from "../../src/contracts/appointmentContract.ts";
import { billingCursorHeader } from "../../src/contracts/billingContract.ts";
import type { AnalyticsRequest, AnalyticsResponse } from "../../src/server/reporting/request.ts";
import { createZandaClient } from "../../src/server/zanda/client.ts";

type AppointmentsHandler = ReturnType<typeof createAppointmentsHandler>;

const loopbackHostPattern = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const loopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Locally there is no dashboard authentication, and the Zanda key reads clinical records. Answer only
 * the dashboard itself: a same-origin fetch addressed to, and arriving from, this machine.
 */
function isSameOriginLoopbackRequest({ headers, socket }: IncomingMessage) {
  return loopbackHostPattern.test(headers.host ?? "")
    && loopbackAddresses.has(socket.remoteAddress ?? "")
    && !headers["x-forwarded-for"]
    && headers["sec-fetch-site"] === "same-origin";
}

/** Presents the query the way Vercel does, with repeated keys as arrays. */
function toAnalyticsRequest(method: string | undefined, searchParams: URLSearchParams): AnalyticsRequest {
  const query = Object.fromEntries([...new Set(searchParams.keys())].map(key => {
    const values = searchParams.getAll(key);
    return [key, values.length === 1 ? values[0] : values];
  }));
  return { method, query };
}

function toAnalyticsResponse(response: ServerResponse): AnalyticsResponse {
  const adapter: AnalyticsResponse = {
    json(body) {
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.end(JSON.stringify(body));
    },
    setHeader(name, value) {
      response.setHeader(name, value);
    },
    status(statusCode) {
      response.statusCode = statusCode;
      return adapter;
    },
  };
  return adapter;
}

/** Use the same handler as production behind the local access check. */
export function createLocalAppointmentsMiddleware(handler: AppointmentsHandler): Connect.NextHandleFunction {
  return (request, response, next) => {
    const url = request.url ?? "";
    if (url !== appointmentsApiPath && !url.startsWith(`${appointmentsApiPath}?`)) return next();

    const localResponse = toAnalyticsResponse(response);
    if (!isSameOriginLoopbackRequest(request)) {
      localResponse.setHeader("Cache-Control", "no-store");
      localResponse.status(403).json({ error: "Only the dashboard on localhost can read appointments." });
      return;
    }
    const params = new URLSearchParams(url.slice(appointmentsApiPath.length));
    const input = toAnalyticsRequest(request.method, params);
    const headers: Record<string, string | string[]> = {};
    for (const name of [billingCursorHeader, zandaRefreshHeader]) {
      const value = request.headers[name];
      if (value !== undefined) headers[name] = value;
    }
    handler(Object.keys(headers).length ? { ...input, headers } : input, localResponse).catch(next);
  };
}

export function zandaPlugin(): Plugin {
  return {
    name: "vive-zanda",
    configureServer(server) {
      const { ZANDA_API_KEY } = loadEnv(server.config.mode, server.config.envDir, "ZANDA_API_KEY");
      const client = createZandaClient({ apiKey: ZANDA_API_KEY, fetch: globalThis.fetch });
      server.middlewares.use(createLocalAppointmentsMiddleware(createAppointmentsHandler(() => client)));
    },
  };
}
