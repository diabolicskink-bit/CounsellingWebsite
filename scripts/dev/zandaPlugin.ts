import { loadEnv, type Plugin } from "vite";
import { createZandaClient, zandaId } from "../../src/server/zanda/client.ts";

export function zandaPlugin(): Plugin {
  return {
    name: "vive-zanda",
    configureServer(server) {
      const { ZANDA_API_KEY } = loadEnv("development", server.config.envDir, "ZANDA_API_KEY");
      const client = createZandaClient({ apiKey: ZANDA_API_KEY, fetch: globalThis.fetch });

      server.middlewares.use(async (request, response, next) => {
        const includeRaw = request.url === "/api/analytics/appointments?raw=1";
        const id = zandaId(request.url?.match(/^\/api\/analytics\/appointments\?id=(\d+)$/)?.[1]);
        if (!id && !includeRaw && request.url !== "/api/analytics/appointments") return next();
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Content-Type", "application/json");
        const { headers, socket } = request;
        if (
          request.method !== "GET"
          || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(headers.host ?? "")
          || !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(socket.remoteAddress ?? "")
          || headers["x-forwarded-for"]
          || headers["sec-fetch-site"] !== "same-origin"
        ) {
          response.statusCode = 403;
          return response.end(JSON.stringify({ error: "Open this page on localhost." }));
        }

        const result = id ? await client.getAppointment(id) : await client.listUpcomingAppointments({ includeRaw });
        if (result.type === "failed") {
          response.statusCode = 502;
          const error = result.reason === "configuration"
            ? "Set ZANDA_API_KEY in .env.development.local and restart the dev server."
            : `Could not load appointments (${result.reason}).`;
          return response.end(JSON.stringify({ error }));
        }
        const { type, ...payload } = result;
        response.end(JSON.stringify(payload));
      });
    },
  };
}
