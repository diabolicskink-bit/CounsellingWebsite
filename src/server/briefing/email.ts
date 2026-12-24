import { privateRoutePaths } from "../../app/routes.ts";
import { australianRegionLabels } from "../../shared/australianRegions.ts";
import {
  isPaidTrafficSource,
  type AnalyticsTrafficSource,
  type OverviewAnalyticsDay,
} from "../../shared/reporting/reports.ts";
import type { VisitDeviceType } from "../../shared/visits/clientEnvironment.ts";
import { getTimeZoneInfo, perthTimeZone, perthUtcOffsetMinutes } from "../../shared/zonedTime.ts";
import { escapeHtml as esc } from "../enquiry/html.ts";
import type { MorningAnalytics, MorningEnquiry } from "../reporting/reader.ts";
import type { DayAppointments } from "../zanda/services/agenda.ts";
import { dayPlan, type DayPlan, type PlanEntry } from "./dayPlan.ts";
import { sourceName, trafficBreakdown, type Tally, type TrafficBreakdown } from "./traffic.ts";

const site = "https://vivecounselling.com.au";

// Email clients ignore custom properties, so these literals follow the site palette.
const colour = {
  canvas: "#f2efe8", card: "#fcfcfa", border: "#e4dfd4", divider: "#ebe7df", tile: "#eff4f0",
  ink: "#1f231f", body: "#3f493f", muted: "#505a51", faint: "#727c73", line: "#c5cdc3",
  cedarDark: "#1d4034", cedar: "#234b3d", headerRule: "#47645a",
  sage: "#c8d9cc", sageDeep: "#b9d0c0", sageGlow: "#87ac91", sageSoft: "#dfe8dc", tan: "#c7ae8f",
  errorSurface: "#f8eae6", errorRule: "#a84332", errorInk: "#7b2f25",
};
const serif = "Georgia,'Times New Roman',serif";
const sans = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
// Georgia only has old-style numerals, which wander above and below the line at display sizes.
const figure = `font:600 30px/1.1 ${sans};letter-spacing:-0.5px;white-space:nowrap`;
const chartDays = 14;

// Formatting

const longDate = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const axisDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** Join the parts so a runtime that adds commas still reads “Thursday 31 December”. */
function dateLabel(format: Intl.DateTimeFormat, dateKey: string) {
  return format.formatToParts(Date.parse(`${dateKey}T12:00:00Z`))
    .filter(part => part.type !== "literal").map(part => part.value).join(" ");
}

function clock(timestamp: number, offsetMinutes = perthUtcOffsetMinutes) {
  const local = new Date(timestamp + offsetMinutes * 60_000);
  const hours = local.getUTCHours();
  return `${hours % 12 || 12}:${String(local.getUTCMinutes()).padStart(2, "0")} ${hours < 12 ? "am" : "pm"}`;
}

function duration(minutes: number, compact = false) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes - hours * 60);
  if (compact) return hours ? `${hours}h${rest ? ` ${rest}m` : ""}` : `${rest}m`;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

function count(value: number, one: string, many = `${one}s`) {
  return `${value} ${value === 1 ? one : many}`;
}

function clip(value: string, length: number) {
  const single = value.replace(/\s+/g, " ").trim();
  return single.length > length ? `${single.slice(0, length - 1)}…` : single;
}

// Layout primitives

function table(rows: string, style = "", width = "100%") {
  return `<table role="presentation" width="${width}" cellpadding="0" cellspacing="0" border="0" style="${style}">${rows}</table>`;
}

function card(content: string) {
  return `<tr><td style="padding-top:16px">${table(`<tr><td style="padding:26px 24px">${content}</td></tr>`,
    `background:${colour.card};border:1px solid ${colour.border};border-radius:16px;border-collapse:separate`)}</td></tr>`;
}

function heading(eyebrow: string, title: string, aside = "") {
  return table(`<tr>
    <td valign="bottom">
      <div style="font:600 11px/1.2 ${sans};letter-spacing:1.6px;text-transform:uppercase;color:${colour.cedar}">${esc(eyebrow)}</div>
      <div style="margin-top:6px;font:400 23px/1.2 ${serif};color:${colour.ink}">${esc(title)}</div>
    </td>
    ${aside ? `<td valign="bottom" align="right" style="padding-left:12px;white-space:nowrap">${aside}</td>` : ""}
  </tr>`);
}

function pill(text: string, background: string, color: string) {
  return `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${background};font:600 12px/1.3 ${sans};color:${color};white-space:nowrap">${esc(text)}</span>`;
}

function note(text: string, tone: "quiet" | "error" = "quiet") {
  const [background, color] = tone === "error" ? [colour.errorSurface, colour.errorInk] : [colour.tile, colour.muted];
  return `<p style="margin:16px 0 0;padding:12px 14px;border-radius:10px;background:${background};font:14px/1.45 ${sans};color:${color}">${esc(text)}</p>`;
}

function label(text: string, aside = "") {
  return table(`<tr>
    <td style="font:600 13px/1.3 ${sans};color:${colour.body}">${esc(text)}</td>
    ${aside ? `<td align="right" style="font:12px/1.3 ${sans};color:${colour.faint}">${aside}</td>` : ""}
  </tr>`, "margin:26px 0 10px");
}

function swatch(color: string, round = false) {
  return `<span style="display:inline-block;width:9px;height:9px;margin-right:5px;border-radius:${round ? 5 : 2}px;background:${color};vertical-align:middle"></span>`;
}

function button(text: string, url: string) {
  return table(`<tr><td bgcolor="${colour.cedarDark}" style="border-radius:999px">
    <a href="${esc(url)}" style="display:inline-block;padding:11px 20px;border-radius:999px;font:600 14px/1.2 ${sans};color:${colour.card};text-decoration:none">${esc(text)} &rarr;</a>
  </td></tr>`, "margin-top:24px", "auto");
}

// Today

function sessionNames(entry: Extract<PlanEntry, { kind: "session" }>) {
  return entry.clients.map(client => clip(client?.name ?? "", 80) || "Name unavailable").join(" & ") || "Name unavailable";
}

/** The client's own clock for anyone outside Perth time, such as “12:00 pm AEDT their time”. */
function localTimes(entry: Extract<PlanEntry, { kind: "session" }>) {
  const labels = new Set<string>();
  for (const client of entry.clients) {
    const zone = client?.timeZone;
    if (!zone || zone === perthTimeZone) continue;
    try {
      const { abbreviation, offsetMinutes } = getTimeZoneInfo(new Date(entry.start), zone);
      if (offsetMinutes !== perthUtcOffsetMinutes) labels.add(`${clock(entry.start, offsetMinutes)} ${abbreviation} their time`);
    } catch {
      // An unrecognised zone leaves the Perth time on its own.
    }
  }
  return [...labels];
}

type PlanRow = { kind: PlanEntry["kind"]; start: string; end: string; title: string; meta: string[] };

function planRows(plan: DayPlan): PlanRow[] {
  return plan.entries.map(entry => {
    if (entry.kind === "free") {
      return { kind: "free", start: "", end: "", title: `${duration(entry.minutes)} free`, meta: [] };
    }
    if (entry.kind === "session") {
      return {
        kind: "session", start: clock(entry.start), end: clock(entry.finish), title: sessionNames(entry),
        meta: [duration((entry.finish - entry.start) / 60_000), ...localTimes(entry)],
      };
    }
    const timed = !entry.allDay && entry.finish !== null && entry.finish > entry.start;
    const title = clip(entry.title ?? "", 80);
    return {
      kind: "personal",
      start: entry.allDay ? "All day" : clock(entry.start),
      end: timed ? clock(entry.finish!) : "",
      title: title || "Personal appointment",
      meta: [...(title ? ["Personal"] : []), ...(timed ? [duration((entry.finish! - entry.start) / 60_000)] : [])],
    };
  });
}

function planRowHtml({ kind, start, end, title, meta }: PlanRow) {
  if (kind === "free") {
    return `<tr><td></td><td style="padding:7px 0 7px 17px;border-left:2px dashed ${colour.line}">
      <span style="font:italic 13px/1.4 ${sans};color:${colour.faint}">${esc(title)}</span></td></tr>`;
  }
  const personal = kind === "personal";
  return `<tr>
    <td width="80" valign="top" style="padding:12px 12px 12px 0;white-space:nowrap">
      <div style="font:600 15px/1.3 ${sans};color:${colour.ink}">${esc(start)}</div>
      ${end ? `<div style="font:13px/1.4 ${sans};color:${colour.faint}">${esc(end)}</div>` : ""}
    </td>
    <td valign="top" style="padding:12px 0 12px 16px;border-left:3px solid ${personal ? colour.tan : colour.sageGlow}">
      <div style="font:600 17px/1.3 ${sans};color:${personal ? colour.body : colour.ink}">${esc(title)}</div>
      <div style="margin-top:3px;font:13px/1.45 ${sans};color:${colour.muted}">${esc(meta.join(" · "))}</div>
    </td>
  </tr>`;
}

function calendarProblem({ clients, personal }: DayAppointments) {
  if (!clients && !personal) return "Neither calendar could be loaded from Zanda.";
  if (!clients) return "Client appointments couldn’t be loaded from Zanda, so free time isn’t shown.";
  if (!personal) return "Personal appointments couldn’t be loaded from Zanda, so free time isn’t shown.";
  return "";
}

function daySummary(appointments: DayAppointments, plan: DayPlan) {
  if (!appointments.clients) return "Your client calendar couldn’t be loaded this morning.";
  if (!plan.sessions || plan.firstStart === null || plan.lastFinish === null) return "No client sessions booked today.";
  if (plan.sessions === 1) return `One session today, ${clock(plan.firstStart)} to ${clock(plan.lastFinish)}.`;
  return `First session at ${clock(plan.firstStart)}, last one finishing at ${clock(plan.lastFinish)}.`;
}

function today(appointments: DayAppointments, plan: DayPlan) {
  const problem = calendarProblem(appointments);
  const rows = planRows(plan);
  const empty = !rows.length && !problem ? "Nothing booked today." : "";
  const html = card(heading("Today", "Your day")
    + (problem ? note(problem, "error") : "")
    + (rows.length ? table(rows.map(planRowHtml).join(""), "margin-top:16px") : "")
    + (empty ? note(empty) : "")
    + button("Open Today", site + privateRoutePaths.overview));

  const text = ["TODAY", problem, empty, ...rows.map(row => row.kind === "free"
    ? `${" ".repeat(24)}(${row.title})`
    : `  ${[row.start, row.end].filter(Boolean).join(" – ").padEnd(22)}${row.title}${row.meta.length ? ` · ${row.meta.join(" · ")}` : ""}`),
  `Open Today: ${site}${privateRoutePaths.overview}`].filter(Boolean).join("\n");
  return { html, text };
}

// Yesterday's enquiries

const outcomes = {
  enquiry_sent: { name: "Form", background: colour.sageSoft, color: colour.cedar },
  phone_link_clicked: { name: "Phone", background: colour.sageSoft, color: colour.cedar },
  email_link_clicked: { name: "Email", background: colour.sageSoft, color: colour.cedar },
  enquiry_failed: { name: "Didn’t send", background: colour.errorRule, color: colour.card },
} satisfies Record<MorningEnquiry["eventType"], { name: string; background: string; color: string }>;

function arrival({ trafficSource, referrerHost, matchedKeyword }: MorningEnquiry) {
  const keyword = matchedKeyword && isPaidTrafficSource(trafficSource) ? ` · “${clip(matchedKeyword, 60)}”` : "";
  return sourceName(trafficSource, referrerHost) + keyword;
}

function enquiryRowHtml(enquiry: MorningEnquiry, index: number) {
  const { name, background, color } = outcomes[enquiry.eventType];
  return `<tr><td style="padding:14px 0;${index ? `border-top:1px solid ${colour.divider}` : ""}">${table(`<tr>
    <td width="96" valign="top" style="padding-top:1px">${pill(name, background, color)}</td>
    <td valign="top">
      <div style="font:600 15px/1.35 ${sans};color:${colour.ink}">${esc(clock(Date.parse(enquiry.occurredAt)))}
        <span style="font-weight:400;color:${colour.body}">· ${esc(arrival(enquiry))}</span></div>
      <div style="margin-top:2px;font:13px/1.45 ${sans};color:${colour.muted}">Landed on ${esc(clip(enquiry.landingPath, 60))}</div>
    </td>
  </tr>`)}</td></tr>`;
}

function enquiries({ enquiries: outcomesList }: MorningAnalytics) {
  const counted = outcomesList.filter(enquiry => enquiry.eventType !== "enquiry_failed").length;
  const failed = outcomesList.filter(enquiry => enquiry.eventType === "enquiry_failed");
  const warning = failed.length
    ? `${failed.length === 1 ? "A form didn’t send" : `${failed.length} forms didn’t send`} at ${failed.map(event => clock(Date.parse(event.occurredAt))).join(", ")}. They may have phoned or emailed instead.`
    : "";
  const aside = counted ? pill(count(counted, "enquiry", "enquiries"), colour.cedar, colour.card) : "";
  const html = card(heading("Yesterday", "Enquiries", aside)
    + (warning ? note(warning, "error") : "")
    + (outcomesList.length
      ? table(outcomesList.map(enquiryRowHtml).join(""), "margin-top:12px")
      : note("No enquiries came in yesterday.")));

  const text = [`ENQUIRIES YESTERDAY · ${counted}`, warning,
    ...outcomesList.map(enquiry => `  ${clock(Date.parse(enquiry.occurredAt)).padEnd(10)}${outcomes[enquiry.eventType].name} · ${arrival(enquiry)} · landed on ${clip(enquiry.landingPath, 60)}`),
    outcomesList.length ? "" : "  No enquiries came in yesterday."].filter(Boolean).join("\n");
  return { html, text, counted, failed: failed.length };
}

// Yesterday's traffic

function usual(value: number, average: number) {
  const typical = average >= 10 ? String(Math.round(average)) : String(Math.round(average * 10) / 10);
  const margin = Math.max(1, average * 0.15);
  if (value >= average + margin) return { text: `▲ Above usual (${typical})`, color: colour.cedar };
  if (value <= average - margin) return { text: `▼ Below usual (${typical})`, color: colour.body };
  return { text: `About usual (${typical})`, color: colour.muted };
}

/** Tiles share one row, with spacer cells as gutters, so they keep equal heights when text wraps. */
function tiles(items: { name: string; value: number; detail: string; color: string }[]) {
  const gutter = `<td width="2%" style="font-size:0;line-height:0">&nbsp;</td>`;
  return table(`<tr>${items.map(({ name, value, detail, color }) => `<td width="32%" valign="top" bgcolor="${colour.tile}" style="padding:14px 14px 13px;border-radius:12px">
      <div style="font:13px/1.3 ${sans};color:${colour.muted}">${esc(name)}</div>
      <div style="margin-top:6px;${figure};color:${colour.ink}">${value}</div>
      <div style="margin-top:6px;font:600 12px/1.35 ${sans};color:${color}">${esc(detail)}</div>
    </td>`).join(gutter)}</tr>`, "margin-top:18px;border-collapse:separate");
}

function chart(days: OverviewAnalyticsDay[]) {
  const peak = Math.max(1, ...days.map(day => day.visits));
  const half = Math.floor(days.length / 2);
  const bars = days.map((day, index) => {
    const height = day.visits ? Math.max(3, Math.round(64 * day.visits / peak)) : 2;
    const fill = index === days.length - 1 ? colour.cedar : day.visits ? colour.sageDeep : colour.line;
    const dot = day.enquiries
      ? `<div style="width:7px;height:7px;margin:0 auto 4px;border-radius:4px;background:${colour.tan};font-size:0;line-height:0">&nbsp;</div>`
      : "";
    return `<td width="${(100 / days.length).toFixed(2)}%" valign="bottom" align="center" style="height:84px;padding:0 2px;border-bottom:1px solid ${colour.line}">${dot}${table(
      `<tr><td height="${height}" bgcolor="${fill}" style="height:${height}px;border-radius:3px 3px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>`,
      "margin:0 auto", "72%")}</td>`;
  }).join("");
  const axis = `font:12px/1.3 ${sans};color:${colour.faint};padding-top:6px`;
  return label("Visits over the last two weeks", `${swatch(colour.tan, true)}Enquiry`)
    + table(`<tr>${bars}</tr><tr>
      <td colspan="${half}" style="${axis}">${esc(dateLabel(axisDate, days[0].date))}</td>
      <td colspan="${days.length - half}" align="right" style="${axis}">Yesterday</td>
    </tr>`, "table-layout:fixed");
}

const sourceColours: Record<AnalyticsTrafficSource, string> = {
  paid: colour.cedar, repeat_paid: colour.sageGlow, referral: colour.tan, direct: colour.sageDeep, internal: colour.line,
};
const deviceColours: Record<VisitDeviceType, string> = {
  mobile: colour.cedar, desktop: colour.sageGlow, tablet: colour.tan, unknown: colour.line,
};
const countryNames = new Intl.DisplayNames(["en-AU"], { type: "region" });
/** Location rows listed before the rest are combined as “Elsewhere”. */
const listedPlaces = 6;

function activeTime(seconds: number) {
  const rounded = Math.round(seconds);
  const minutes = Math.floor(rounded / 60);
  return minutes ? `${minutes}m ${rounded % 60}s` : `${rounded}s`;
}

/** Pages and active time per visit, as table cells. */
function perVisit({ visits, pages, activeSeconds }: Tally) {
  return visits ? [(pages / visits).toFixed(1), activeTime(activeSeconds / visits)] : ["–", "–"];
}

function splitBar(segments: { value: number; fill: string }[]) {
  const total = segments.reduce((sum, { value }) => sum + value, 0);
  return table(`<tr>${segments.filter(({ value }) => value > 0).map(({ value, fill }) =>
    `<td width="${(100 * value / total).toFixed(1)}%" height="10" bgcolor="${fill}" style="height:10px;font-size:0;line-height:0">&nbsp;</td>`,
  ).join("")}</tr>`, "border-radius:5px;overflow:hidden;border-collapse:separate");
}

function legend(items: { text: string; fill: string }[]) {
  return `<div>${items.map(({ text, fill }) =>
    `<span style="display:inline-block;margin:8px 14px 0 0;font:13px/1.3 ${sans};color:${colour.body};white-space:nowrap">${swatch(fill)}${esc(text)}</span>`,
  ).join("")}</div>`;
}

type DataRow = { cells: (string | number)[]; key?: string };

/**
 * The first column names the row; the rest are right-aligned figures with the first in bold. A colour key sits
 * in its own column so a long name cannot wrap away from it.
 */
function dataTable(headers: string[], rows: DataRow[]) {
  const keyed = rows.some(row => row.key);
  const align = (index: number) => index ? `align="right"` : "";
  // Long site names and paths must wrap, or the table pushes past a phone's width.
  const spacing = (index: number) => index ? "padding-left:10px;white-space:nowrap;" : "overflow-wrap:anywhere;word-break:break-word;";
  const cell = `padding-top:8px;padding-bottom:8px;border-top:1px solid ${colour.divider};color:${colour.ink}`;
  const head = (keyed ? `<td width="15"></td>` : "") + headers.map((text, index) =>
    `<td ${align(index)} style="${spacing(index)}padding-bottom:6px;font:12px/1.3 ${sans};color:${colour.faint}">${esc(text)}</td>`,
  ).join("");
  const body = rows.map(({ cells, key }) => `<tr>${keyed
    ? `<td width="15" valign="top" style="${cell};font:14px/1.35 ${sans}">${key ? swatch(key) : ""}</td>`
    : ""}${cells.map((value, index) =>
    `<td ${align(index)} valign="top" style="${spacing(index)}${cell};font:${index === 1 ? 600 : 400} 14px/1.35 ${sans}">${esc(String(value))}</td>`,
  ).join("")}</tr>`).join("");
  return table(`<tr>${head}</tr>${body}`, "margin-top:4px");
}

function textTable(headers: string[], rows: DataRow[]) {
  const lines = [headers, ...rows.map(row => row.cells.map(String))];
  const widths = headers.map((_, index) => Math.max(...lines.map(cells => cells[index].length)));
  return lines.map(cells => `    ${cells.map((value, index) =>
    index ? value.padStart(widths[index] + 2) : value.padEnd(widths[0])).join("")}`).join("\n");
}

function caption(text: string) {
  return `<p style="margin:8px 0 0;font:12px/1.45 ${sans};color:${colour.faint}">${esc(text)}</p>`;
}

function section(title: string, html: string, text: string) {
  return { html: label(title) + html, text: `  ${title}\n${text}` };
}

function sourceSection({ sources }: TrafficBreakdown) {
  if (!sources.length) return null;
  const categories = (Object.keys(sourceColours) as AnalyticsTrafficSource[]).map(source => ({
    value: sources.filter(row => row.source === source).reduce((sum, row) => sum + row.visits, 0),
    fill: sourceColours[source],
  }));
  const headers = ["Source", "Visits", "Pages", "Active", "Enquired"];
  const rows = sources.map(row => ({
    key: sourceColours[row.source], cells: [row.name, row.visits, ...perVisit(row), row.enquired],
  }));
  return section("Where visits came from",
    splitBar(categories) + `<div style="height:14px;font-size:0;line-height:0">&nbsp;</div>` + dataTable(headers, rows)
      + caption("Pages and active time are averages per visit. Enquired counts visits that made an enquiry."),
    textTable(headers, rows));
}

function keywordSection({ keywords }: TrafficBreakdown) {
  if (!keywords.length) return null;
  const headers = ["Keyword", "Visits", "Pages", "Active", "Enquired"];
  const rows = keywords.map(row => ({ cells: [row.name, row.visits, ...perVisit(row), row.enquired] }));
  return section("Google Ads keywords", dataTable(headers, rows), textTable(headers, rows));
}

function pageSection({ pages }: TrafficBreakdown) {
  if (!pages.length) return null;
  const headers = ["Page", "Views", "Landed"];
  const rows = pages.map(row => ({ cells: [clip(row.path, 44), row.views, row.landings] }));
  return section("Pages", dataTable(headers, rows) + caption("Landed counts visits that started on the page."),
    textTable(headers, rows));
}

function placeName(code: string) {
  if (code === "AU") return "Australia, state unknown";
  if (code in australianRegionLabels) return australianRegionLabels[code as keyof typeof australianRegionLabels];
  try {
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function locationSection({ locations }: TrafficBreakdown) {
  const places = [
    ...(locations.wa ? [["WA", locations.wa] as const] : []), ...locations.states, ...locations.countries,
  ].sort(([, left], [, right]) => right - left);
  const listed = places.length > listedPlaces + 1 ? places.slice(0, listedPlaces) : places;
  const elsewhere = places.slice(listed.length).reduce((sum, [, value]) => sum + value, 0);
  const rows = [
    ...listed.map(([code, value]) => ({ cells: [placeName(code), value] })),
    ...(elsewhere ? [{ cells: ["Elsewhere", elsewhere] }] : []),
    ...(locations.unknown ? [{ cells: ["Unknown", locations.unknown] }] : []),
  ];
  if (!rows.length) return null;
  const headers = ["Where", "Visits"];
  return section("Location", dataTable(headers, rows), textTable(headers, rows));
}

function deviceSection({ devices, totals }: TrafficBreakdown) {
  if (!totals.visits) return null;
  const items = (Object.keys(deviceColours) as VisitDeviceType[])
    .filter(device => devices[device] > 0)
    .map(device => ({
      text: `${devices[device]} ${device} (${Math.round(100 * devices[device] / totals.visits)}%)`,
      value: devices[device], fill: deviceColours[device],
    }));
  return section("Devices", splitBar(items) + legend(items), `    ${items.map(item => item.text).join(" · ")}`);
}

function traffic(yesterday: string, analytics: MorningAnalytics | null) {
  const dailyUrl = `${site}${privateRoutePaths.analytics}?date=${yesterday}`;
  const head = heading("Yesterday", "Website traffic",
    `<span style="font:13px/1.4 ${sans};color:${colour.muted}">${esc(dateLabel(shortDate, yesterday))}</span>`);
  if (!analytics) {
    const problem = "Website data couldn’t be loaded this morning.";
    return {
      html: card(head + note(problem, "error") + button("Open Daily activity", dailyUrl)),
      text: ["WEBSITE TRAFFIC", problem, `Open Daily activity: ${dailyUrl}`].join("\n"),
    };
  }

  const { days } = analytics;
  const breakdown = trafficBreakdown(analytics.visits);
  const { totals } = breakdown;
  const previous = days.slice(0, -1);
  const average = (pick: (day: OverviewAnalyticsDay) => number) =>
    previous.reduce((total, day) => total + pick(day), 0) / previous.length;
  const visits = usual(totals.visits, average(day => day.visits));
  const paid = usual(totals.paid, average(day => day.paidVisits));
  const pagesPerVisit = totals.visits ? (totals.pages / totals.visits).toFixed(1) : "0.0";
  const people = totals.visits
    ? `${count(totals.visitors, "visitor")} · ${totals.returning} returning · ${activeTime(totals.activeSeconds / totals.visits)} active per visit`
    : "No visits were recorded.";
  const sections = [sourceSection, keywordSection, pageSection, locationSection, deviceSection]
    .map(build => build(breakdown))
    .filter(part => part !== null);

  const html = card(head
    + tiles([
      { name: "Visits", value: totals.visits, detail: visits.text, color: visits.color },
      { name: "Paid visits", value: totals.paid, detail: paid.text, color: paid.color },
      { name: "Page views", value: totals.pages, detail: `${pagesPerVisit} per visit`, color: colour.muted },
    ])
    + `<p style="margin:14px 0 0;font:13px/1.45 ${sans};color:${colour.muted}">${esc(people)}</p>`
    + chart(days.slice(-chartDays))
    + sections.map(part => part.html).join("")
    + button("Open Daily activity", dailyUrl));

  const text = [`WEBSITE TRAFFIC · ${dateLabel(shortDate, yesterday)}`,
    `  Visits ${totals.visits} · ${visits.text.replace(/^[▲▼] /, "")}`,
    `  Paid visits ${totals.paid} · ${paid.text.replace(/^[▲▼] /, "")}`,
    `  Page views ${totals.pages} · ${pagesPerVisit} per visit`,
    `  ${people}`, ...sections.map(part => part.text),
    `Open Daily activity: ${dailyUrl}`].join("\n");
  return { html, text };
}

// Message

function header(todayKey: string, summary: string, glance: { value: string; name: string }[]) {
  const cells = glance.map(({ value, name }) => `<td width="33%" valign="top" style="padding:18px 12px 0 0">
    <div style="${figure};font-size:26px;color:${colour.card}">${esc(value)}</div>
    <div style="margin-top:6px;font:13px/1.3 ${sans};color:${colour.sageDeep}">${esc(name)}</div>
  </td>`).join("");
  return `<tr><td bgcolor="${colour.cedarDark}" style="padding:28px 26px 24px;border-radius:18px">
    <div style="font:600 11px/1.2 ${sans};letter-spacing:2px;text-transform:uppercase;color:${colour.sage}">${esc(dateLabel(longDate, todayKey))}</div>
    <h1 style="margin:14px 0 0;font:400 34px/1.15 ${serif};color:${colour.card}">Good morning, Joel</h1>
    <p style="margin:8px 0 0;font:16px/1.5 ${sans};color:${colour.sage}">${esc(summary)}</p>
    ${table(`<tr>${cells}</tr>`, `margin-top:22px;border-top:1px solid ${colour.headerRule}`)}
  </td></tr>`;
}

export function buildMorningBriefing(
  todayKey: string, yesterday: string, appointments: DayAppointments, analytics: MorningAnalytics | null,
) {
  const plan = dayPlan(todayKey, appointments);
  const summary = daySummary(appointments, plan);
  const day = today(appointments, plan);
  const enquiry = analytics ? enquiries(analytics) : null;
  const website = traffic(yesterday, analytics);

  const sessionsKnown = appointments.clients !== null;
  const glance = [
    { value: sessionsKnown ? String(plan.sessions) : "–", name: plan.sessions === 1 ? "session today" : "sessions today" },
    { value: sessionsKnown && plan.sessions ? duration(plan.bookedMinutes, true) : "–", name: "booked" },
    { value: enquiry ? String(enquiry.counted) : "–", name: enquiry?.counted === 1 ? "enquiry yesterday" : "enquiries yesterday" },
  ];

  // Client names stay out of the subject and preview text, which show on lock screens.
  const subjectParts = [
    dateLabel(shortDate, todayKey),
    !sessionsKnown ? "Calendar unavailable"
      : plan.sessions && plan.firstStart !== null ? `${count(plan.sessions, "session")} from ${clock(plan.firstStart)}` : "No sessions",
    enquiry && (enquiry.counted ? `${count(enquiry.counted, "enquiry", "enquiries")} yesterday` : "No enquiries yesterday"),
    enquiry?.failed && (enquiry.failed === 1 ? "a form didn’t send" : `${enquiry.failed} forms didn’t send`),
  ].filter(Boolean);
  const subject = subjectParts.join(" · ");
  const preview = [summary, analytics && `${count(analytics.visits.length, "website visit")} yesterday.`].filter(Boolean).join(" ");
  const footnote = "Usual is the daily average over the previous four weeks. Website figures leave out identified bots, "
    + "excluded visitors and excluded enquiries. Paid visits come from Google Ads; a return visit from the same ad click "
    + "is listed as Google Ads (return) and not counted as paid again. Phone and email enquiries are link clicks.";

  const text = [
    "Good morning, Joel", `${dateLabel(longDate, todayKey)} · Perth time`, summary,
    day.text, enquiry?.text, website.text, footnote,
  ].filter(Boolean).join("\n\n");

  const html = `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${colour.canvas};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(preview)}${"&zwnj;&nbsp;".repeat(60)}</div>
${table(`<tr><td align="center" style="padding:20px 12px 36px">
  ${table(`${header(todayKey, summary, glance)}${day.html}${enquiry?.html ?? ""}${website.html}
    <tr><td style="padding:22px 18px 0;font:12px/1.6 ${sans};color:${colour.faint};text-align:center">${esc(footnote)}</td></tr>`,
    "max-width:600px")}
</td></tr>`, `background:${colour.canvas}`)}
</body>
</html>`;
  return { subject, text, html };
}
