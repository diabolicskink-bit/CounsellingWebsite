import {
  enquiryEventTypes,
  type ExcludedEnquiriesReport,
  type ExcludedEnquirySummary,
} from "../../shared/reporting/reports.ts";
import { isExcludedEnquirySummary } from "../../shared/reporting/validation.ts";
import type { VisitDatabase } from "../visit-database.ts";
import { resolveAnalyticsDatabase } from "./database.ts";
import { timestampString } from "./row-values.ts";

type EnquiryExclusionRow = Record<string, unknown>;

export class UnknownAnalyticsEnquiryError extends Error {
  constructor() {
    super("The analytics enquiry does not exist.");
    this.name = "UnknownAnalyticsEnquiryError";
  }
}

const enquiryEventTypesSql = enquiryEventTypes.map((type) => `'${type}'`).join(", ");

// Visitor exclusions only annotate rows: an individual marker stays listed so it can still be restored.
export const listExcludedEnquiriesSql = `
SELECT
  events.id::TEXT AS "eventId",
  events.event_type AS "eventType",
  events.occurred_at AS "occurredAt",
  exclusions.excluded_at AS "excludedAt",
  visits.id::TEXT AS "visitId",
  visits.visitor_id::TEXT AS "visitorId",
  visitor_exclusions.visitor_id IS NOT NULL AS "isVisitorExcluded"
FROM analytics_excluded_enquiries AS exclusions
JOIN site_visit_events AS events ON events.id = exclusions.event_id
JOIN site_visits AS visits ON visits.id = events.visit_id
LEFT JOIN analytics_excluded_visitors AS visitor_exclusions ON visitor_exclusions.visitor_id = visits.visitor_id
WHERE events.event_type IN (${enquiryEventTypesSql})
ORDER BY exclusions.excluded_at DESC, events.occurred_at DESC, events.id DESC;
`;

export const setEnquiryExclusionSql = `
WITH known_enquiry AS MATERIALIZED (
  SELECT id FROM site_visit_events
  WHERE id = $1::UUID AND event_type IN (${enquiryEventTypesSql})
),
inserted_exclusion AS (
  INSERT INTO analytics_excluded_enquiries (event_id)
  SELECT id FROM known_enquiry WHERE $2::BOOLEAN
  ON CONFLICT (event_id) DO NOTHING
),
deleted_exclusion AS (
  DELETE FROM analytics_excluded_enquiries AS exclusions
  USING known_enquiry
  WHERE exclusions.event_id = known_enquiry.id AND NOT $2::BOOLEAN
)
SELECT EXISTS (SELECT 1 FROM known_enquiry) AS "enquiryExists",
  $2::BOOLEAN AS "isExcluded";
`;

function normalizeExcludedEnquiry(row: EnquiryExclusionRow): ExcludedEnquirySummary {
  const enquiry = {
    eventId: row.eventId,
    eventType: row.eventType,
    excludedAt: timestampString(row.excludedAt, "exclusion time"),
    isVisitorExcluded: row.isVisitorExcluded,
    occurredAt: timestampString(row.occurredAt, "enquiry time"),
    visitId: row.visitId,
    visitorId: row.visitorId,
  };

  if (!isExcludedEnquirySummary(enquiry)) {
    throw new TypeError("Analytics row has an invalid excluded enquiry.");
  }
  return enquiry;
}

export async function readExcludedEnquiries(
  database?: VisitDatabase,
): Promise<ExcludedEnquiriesReport> {
  const rows = await resolveAnalyticsDatabase(database).query(
    listExcludedEnquiriesSql,
    [],
  ) as EnquiryExclusionRow[];

  return { type: "excludedEnquiries", enquiries: rows.map(normalizeExcludedEnquiry) };
}

export async function setEnquiryExclusion(
  eventId: string,
  isExcluded: boolean,
  database?: VisitDatabase,
) {
  const rows = await resolveAnalyticsDatabase(database).query(
    setEnquiryExclusionSql,
    [eventId, isExcluded],
  ) as EnquiryExclusionRow[];
  const result = rows[0];

  if (!result || typeof result.enquiryExists !== "boolean" || typeof result.isExcluded !== "boolean") {
    throw new TypeError("Analytics enquiry exclusion update returned an invalid result.");
  }
  if (!result.enquiryExists) throw new UnknownAnalyticsEnquiryError();

  return { eventId, isExcluded: result.isExcluded };
}
