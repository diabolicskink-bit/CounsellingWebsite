import { privateRoutePaths } from "../../app/routes.ts";
import { escapeHtml } from "../enquiry/html.ts";
import type { MorningAnalytics } from "../reporting/reader.ts";
import type { DayAppointments } from "../zanda/services/agenda.ts";

const site = "https://vivecounselling.com.au";
const dateFormat = new Intl.DateTimeFormat("en-AU", { dateStyle: "full", timeZone: "UTC" });

type Section = {
  heading: string;
  note: string;
  rows: [string, string][];
  link: string;
  url: string;
};

function clockTime(startAt: string) {
  const [hour, minute] = startAt.split(":");
  const hours = Number(hour);
  return `${hours % 12 || 12}:${minute} ${hours < 12 ? "am" : "pm"}`;
}

function appointmentsSection({ clients, personal }: DayAppointments): Section {
  const entries = [
    ...(clients ?? []).map(({ startAt, names }) => ({
      startAt, label: names.map(name => name || "Name unavailable").join(", ") || "Name unavailable",
    })),
    ...(personal ?? []).map(({ startAt, title }) => ({
      startAt, label: title ? `Personal · ${title}` : "Personal appointment",
    })),
  ].sort((left, right) => left.startAt.localeCompare(right.startAt));

  const messages = [];
  if (!clients) messages.push("Client appointments unavailable.");
  if (!personal) messages.push("Personal appointments unavailable.");
  if (!messages.length && !entries.length) messages.push("No appointments today.");
  return {
    heading: "Today’s appointments",
    note: messages.join(" "),
    rows: entries.map(({ startAt, label }) => [clockTime(startAt), label.replace(/\s+/g, " ").trim()]),
    link: "Open dashboard",
    url: site + privateRoutePaths.overview,
  };
}

function analyticsRows(stats: MorningAnalytics): Section["rows"] {
  const { visits, visitors, returning, paid, repeatPaid, direct, referral, internal,
    pageViews, activeSeconds, forms, emailClicks, phoneClicks, failures } = stats;
  const seconds = visits ? Math.round(activeSeconds / visits) : 0;
  const sources = Object.entries({ paid, "repeat paid": repeatPaid, direct, referral, internal })
    .filter(([, count]) => count > 0)
    .map(([source, count]) => `${count} ${source}`);

  return [
    ["Visitors", String(visitors)],
    ["Visits", `${visits} · ${returning} returning`],
    ["Traffic sources", sources.join(" · ") || "No visits"],
    ["Page views", String(pageViews)],
    ["Active time per visit", visits ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : "—"],
    ["Enquiries", String(forms + emailClicks + phoneClicks)],
    ["Forms sent", String(forms)],
    ["Email link clicks", String(emailClicks)],
    ["Phone link clicks", String(phoneClicks)],
    ["Failed form sends", String(failures)],
  ];
}

function analyticsSection(yesterday: string, stats: MorningAnalytics | null): Section {
  const date = dateFormat.format(Date.parse(yesterday));
  return {
    heading: "Yesterday’s website activity",
    note: stats ? date : `${date} · Analytics unavailable.`,
    rows: stats ? analyticsRows(stats) : [],
    link: "View daily analytics",
    url: `${site}${privateRoutePaths.analytics}?date=${yesterday}`,
  };
}

function sectionText({ heading, note, rows, link, url }: Section) {
  return [heading, note, ...rows.map(([label, value]) => `${label}   ${value}`), `${link}  ${url}`]
    .filter(Boolean).join("\n");
}

function sectionHtml({ heading, note, rows, link, url }: Section) {
  const cell = "padding:10px 0;border-bottom:1px solid #e0e8e5;vertical-align:top;text-align:left";
  return `<div style="background:#ffffff;padding:22px 24px;margin-top:12px;border-radius:12px">
    <h2 style="font-size:20px;margin:0 0 6px;color:#174840">${escapeHtml(heading)}</h2>
    ${note ? `<p style="margin:0 0 8px;color:#526860">${escapeHtml(note)}</p>` : ""}
    ${rows.length ? `<table style="width:100%;border-collapse:collapse;font:inherit;color:inherit">
      ${rows.map(([label, value]) => `<tr>
        <th scope="row" style="${cell};width:35%;padding-right:12px;color:#526860;font-size:14px;font-weight:400">${escapeHtml(label)}</th>
        <td style="${cell};font-weight:600;overflow-wrap:anywhere">${escapeHtml(value)}</td>
      </tr>`).join("")}
    </table>` : ""}
    <p style="margin:16px 0 0"><a style="color:#116552;font-weight:600" href="${escapeHtml(url)}">${link} →</a></p>
  </div>`;
}

export function buildMorningBriefing(
  today: string, yesterday: string, appointments: DayAppointments, stats: MorningAnalytics | null,
) {
  const date = dateFormat.format(Date.parse(today));
  const subject = `Vive · ${date}`;
  const sections = [appointmentsSection(appointments), analyticsSection(yesterday, stats)];
  const text = ["Good morning, Joel", `${date} · Perth time`, ...sections.map(sectionText)].join("\n\n");
  const html = `<!doctype html>
<html lang="en-AU">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;background:#edf3f0;color:#183c34;font:16px/1.45 Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">Today’s appointments and yesterday’s website activity for Vive Counselling.${"&zwnj;&nbsp;".repeat(70)}</div>
  <div style="max-width:560px;margin:auto;padding:18px 10px">
    <div style="background:#15483f;color:white;border-radius:12px;padding:24px">
      <div style="font-size:12px;letter-spacing:2px;color:#c6e6da">VIVE COUNSELLING</div>
      <h1 style="font:28px Georgia,serif;margin:14px 0 6px">Good morning, Joel</h1>
      ${date} · Perth time
    </div>
    ${sections.map(sectionHtml).join("")}
  </div>
</body></html>`;
  return { subject, text, html };
}
