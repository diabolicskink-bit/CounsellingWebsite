import { setTimeout as wait } from "node:timers/promises";
import { buildMorningBriefing } from "../src/server/briefing/email.ts";
import { isCronAuthorized } from "../src/server/http/cron.ts";
import { readMorningAnalytics } from "../src/server/reporting/reader.ts";
import type { VisitRequest, VisitResponse } from "../src/server/visits/request.ts";
import { createZandaClient } from "../src/server/zanda/client.ts";
import { getPerthDateKey } from "../src/shared/dates.ts";

// This inbox was approved for client names. Changes to enquiry routing must never redirect the briefing.
const recipient = "joel@vivecounselling.com.au";

type Dependencies = {
  environment?: Readonly<Record<string, string | undefined>>;
  fetch?: typeof globalThis.fetch;
  readAnalytics?: typeof readMorningAnalytics;
};

async function sendBriefing(fetch: typeof globalThis.fetch, apiKey: string, date: string, body: string) {
  // Retry a transient failure once, with the same body and key even if the first request timed out.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `morning-briefing/${date}`,
        },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) return true;
      if (response.status !== 429 && response.status < 500) return false;
    } catch {
      // Provider errors and request details can contain personal information.
    }
    if (attempt === 0) await wait(1_000);
  }
  return false;
}

export function createMorningBriefingHandler({
  environment = process.env, fetch = globalThis.fetch, readAnalytics = readMorningAnalytics,
}: Dependencies = {}) {
  return async function handler(request: VisitRequest, response: VisitResponse) {
    response.setHeader("Cache-Control", "private, no-store");
    const fail = (status: number) => response.status(status).json({ ok: false });
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET");
      return fail(405);
    }
    if (environment.VERCEL_ENV !== "production") return fail(404);
    if (!environment.CRON_SECRET) return fail(500);
    if (!isCronAuthorized(request, environment.CRON_SECRET)) return fail(401);

    const { RESEND_API_KEY: apiKey, ENQUIRY_FROM_EMAIL: from, ZANDA_API_KEY } = environment;
    if (!apiKey || !from) {
      console.error("Morning briefing email configuration missing.");
      return fail(500);
    }

    const now = Date.now();
    const today = getPerthDateKey(new Date(now));
    const yesterday = getPerthDateKey(new Date(now - 86_400_000));
    const zanda = createZandaClient({ apiKey: ZANDA_API_KEY, fetch });
    const [appointments, analytics] = await Promise.all([
      zanda.listDayAppointments(today).catch(() => ({ clients: null, personal: null })),
      readAnalytics(yesterday).catch(() => null),
    ]);
    if (!appointments.clients) console.warn("Morning briefing client appointments unavailable.");
    if (!appointments.personal) console.warn("Morning briefing personal appointments unavailable.");
    if (!analytics) console.warn("Morning briefing analytics unavailable.");

    const email = buildMorningBriefing(today, yesterday, appointments, analytics);
    const sent = await sendBriefing(fetch, apiKey, today, JSON.stringify({ from, to: recipient, ...email }));
    if (!sent) {
      console.error("Morning briefing email failed.");
      return fail(502);
    }
    return response.status(200).json({ ok: true });
  };
}

export default createMorningBriefingHandler();
