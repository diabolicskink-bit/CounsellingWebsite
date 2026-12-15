import { enquiryEventTypes } from "../../contracts/analyticsContract.ts";
import type { VisitDatabase } from "../visit-database.ts";
import { resolveAnalyticsDatabase } from "./database.ts";

export class UnknownAnalyticsEnquiryError extends Error {
  constructor() {
    super("The analytics enquiry does not exist.");
    this.name = "UnknownAnalyticsEnquiryError";
  }
}

const enquiryEventTypesSql = enquiryEventTypes.map((type) => `'${type}'`).join(", ");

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

export async function setEnquiryExclusion(
  eventId: string,
  isExcluded: boolean,
  database?: VisitDatabase,
) {
  const rows = await resolveAnalyticsDatabase(database).query(
    setEnquiryExclusionSql,
    [eventId, isExcluded],
  ) as Record<string, unknown>[];
  const result = rows[0];

  if (!result || typeof result.enquiryExists !== "boolean" || typeof result.isExcluded !== "boolean") {
    throw new TypeError("Analytics enquiry exclusion update returned an invalid result.");
  }
  if (!result.enquiryExists) throw new UnknownAnalyticsEnquiryError();

  return { eventId, isExcluded: result.isExcluded };
}
