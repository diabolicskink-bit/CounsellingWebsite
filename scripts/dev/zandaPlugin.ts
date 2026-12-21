import type { IncomingMessage, ServerResponse } from "node:http";
import { AsyncLocalStorage } from "node:async_hooks";
import { loadEnv, type Connect, type Plugin } from "vite";
import { createAppointmentsHandler, statusBodyLimit } from "../../api/analytics/appointments.ts";
import { appointmentsApiPath, billingCursorHeader, continuityTrace, zandaRefreshHeader } from "../../src/shared/zanda/api.ts";
import type { AnalyticsRequest, AnalyticsResponse } from "../../src/server/http/analytics.ts";
import { createZandaClient } from "../../src/server/zanda/client.ts";

type AppointmentsHandler = ReturnType<typeof createAppointmentsHandler>;

// Development only. Keep timing events in memory, never provider payloads or identifiers.
type Trace = { start: number; lines: string[]; calls: number };
const maxTraces = 8;
const traceLifetimeMs = 120_000;
const traceIdPattern = /^[a-f0-9-]{36}$/;
const traces = new Map<string, Trace>();
const activeTrace = new AsyncLocalStorage<Trace>();
function mark(trace: Trace, event: string) {
  trace.lines.push(`+${Date.now() - trace.start} ms  ${event}`);
}

/** Begin a trace for one continuity request and record how its response ends. */
function startTrace(traceId: string, response: ServerResponse) {
  const trace: Trace = { start: Date.now(), lines: [], calls: 0 };
  if (traces.size >= maxTraces) traces.delete(traces.keys().next().value!);
  traces.set(traceId, trace);
  setTimeout(() => traces.delete(traceId), traceLifetimeMs).unref();
  mark(trace, "Vite received continuity request");
  response.once("close", () => mark(trace, response.writableFinished ? "Response finished" : "Connection closed early"));
  return trace;
}

const tracedFetch: typeof fetch = async (input, init) => {
  const trace = activeTrace.getStore();
  if (!trace) return globalThis.fetch(input, init);
  const path = new URL(String(input)).pathname;
  const resource = path.includes("/invoices") ? "Invoice" : path.includes("/client-profiles") ? "Profile" : "Appointment list";
  const label = `${resource} #${++trace.calls}`;
  mark(trace, `${label} started`);
  try {
    const result = await globalThis.fetch(input, init);
    mark(trace, `${label} HTTP ${result.status}`);
    return result;
  } catch (error) {
    mark(trace, `${label} ${init?.signal?.aborted ? "aborted" : "network failure"}`);
    throw error;
  }
};

const loopbackHostPattern = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const loopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Locally there is no dashboard authentication, and the Zanda key can change client status. Answer only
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

/** The request body as text, or null once it exceeds the status change limit. */
async function readStatusBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > statusBodyLimit) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Use the same handler as production behind the local access check. */
export function createLocalAppointmentsMiddleware(handler: AppointmentsHandler): Connect.NextHandleFunction {
  return (request, response, next) => {
    const url = request.url ?? "";
    if (url !== appointmentsApiPath && !url.startsWith(`${appointmentsApiPath}?`)) return next();

    const localResponse = toAnalyticsResponse(response);
    if (!isSameOriginLoopbackRequest(request)) {
      localResponse.setHeader("Cache-Control", "no-store");
      localResponse.status(403).json({ error: "Only the dashboard on localhost can access appointments." });
      return;
    }
    const params = new URLSearchParams(url.slice(appointmentsApiPath.length));
    const token = request.headers[continuityTrace.header];
    const traceId = typeof token === "string" && traceIdPattern.test(token) ? token : null;
    if (params.has(continuityTrace.query)) {
      localResponse.setHeader("Cache-Control", "private, no-store");
      const trace = traceId && request.method === "GET" ? traces.get(traceId) : undefined;
      localResponse.status(trace ? 200 : 404).json({ lines: trace?.lines ?? [] });
      return;
    }

    const input = toAnalyticsRequest(request.method, params);
    if (request.method === "PATCH") {
      readStatusBody(request).then(body => {
        if (body !== null) return handler({ ...input, headers: request.headers, body }, localResponse);
        localResponse.setHeader("Cache-Control", "private, no-store");
        localResponse.status(413).json({ error: "Invalid status request." });
      }).catch(next);
      return;
    }

    const headers: Record<string, string | string[]> = {};
    for (const name of [billingCursorHeader, zandaRefreshHeader]) {
      const value = request.headers[name];
      if (value !== undefined) headers[name] = value;
    }
    const run = () => handler(Object.keys(headers).length ? { ...input, headers } : input, localResponse);
    if (!traceId || !params.has("continuity")) {
      run().catch(next);
      return;
    }
    const trace = startTrace(traceId, response);
    activeTrace.run(trace, run).then(() => {
      mark(trace, response.writableEnded ? `Handler sent HTTP ${response.statusCode}` : "Handler returned without a response");
    }).catch(error => {
      mark(trace, "Handler threw");
      next(error);
    });
  };
}

export function zandaPlugin(): Plugin {
  return {
    name: "vive-zanda",
    configureServer(server) {
      const { ZANDA_API_KEY } = loadEnv(server.config.mode, server.config.envDir, "ZANDA_API_KEY");
      const client = createZandaClient({ apiKey: ZANDA_API_KEY, fetch: tracedFetch });
      server.middlewares.use(createLocalAppointmentsMiddleware(createAppointmentsHandler(() => client)));
    },
  };
}
