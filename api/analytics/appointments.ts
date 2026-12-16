import type { AnalyticsRequest, AnalyticsResponse } from "../../src/server/reporting/request.ts";
import { createZandaClient, zandaId } from "../../src/server/zanda/client.ts";

export default async function handler(request: AnalyticsRequest, response: AnalyticsResponse) {
  response.setHeader("Cache-Control", "private, no-store");
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }
  const query = request.query ?? {};
  const includeRaw = query.raw === "1";
  const id = zandaId(query.id);
  const keys = Object.keys(query);
  if (keys.length > 1 || (keys.length === 1 && !includeRaw && !id)) {
    return response.status(400).json({ error: "Invalid appointment request." });
  }

  const client = createZandaClient({ apiKey: process.env.ZANDA_API_KEY, fetch: globalThis.fetch });
  const result = id ? await client.getAppointment(id) : await client.listUpcomingAppointments({ includeRaw });
  if (result.type === "failed") {
    return response.status(result.reason === "configuration" ? 503 : 502)
      .json({ error: "Appointments are unavailable." });
  }
  const { type, ...payload } = result;
  return response.status(200).json(payload);
}
