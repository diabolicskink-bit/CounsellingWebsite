import { enquiryEventTypes } from "../../shared/reporting/reports.ts";
import { paidAttributionCtes } from "./paid-attribution.ts";

// These literals come only from the shared reporting contract, never request input.
const enquiryEventTypesSql = enquiryEventTypes.map((type) => `'${type}'`).join(", ");

const enquiryExcludedSql = `EXISTS (
  SELECT 1 FROM analytics_excluded_enquiries AS exclusions
  WHERE exclusions.event_id = visit_events.id
)`;

// Counts omit excluded events. Journeys still return the events and their markers.
const includedEnquirySql = `
  visit_events.event_type IN (${enquiryEventTypesSql})
  AND NOT ${enquiryExcludedSql}
`;

const analyticsVisitColumns = `
  ledger.visit_id::TEXT AS "id",
  ledger.visitor_id::TEXT AS "visitorId",
  ledger.visit_number::INTEGER AS "visitNumber",
  (
    SELECT COUNT(*)::INTEGER
    FROM site_visits AS visitor_visits
    WHERE visitor_visits.visitor_id = ledger.visitor_id
  ) AS "totalVisits",
  TO_CHAR(
    ledger.started_at AT TIME ZONE 'Australia/Perth',
    'YYYY-MM-DD'
  ) AS "dateKey",
  ledger.started_at AS "startedAt",
  ledger.last_seen_at AS "lastSeenAt",
  ledger.visit_duration_seconds::INTEGER AS "durationSeconds",
  ledger.landing_path AS "landingPath",
  ledger.referrer_url AS "referrerUrl",
  ledger.referrer_host AS "referrerHost",
  ledger.reporting_traffic_source AS "trafficSource",
  ledger.gclid,
  ledger.ad_code AS "adCode",
  ledger.network_code AS "networkCode",
  ledger.matched_keyword AS "matchedKeyword",
  ledger.match_type AS "matchType",
  ledger.is_bot AS "isBot",
  ledger.bot_name AS "botName",
  ledger.bot_category AS "botCategory",
  visit_record.user_agent AS "userAgent",
  visit_record.device_type AS "deviceType",
  visit_record.is_webdriver AS "isWebDriver",
  visit_record.location_country_code AS "locationCountryCode",
  visit_record.location_region_code AS "locationRegionCode",
  EXISTS (
    SELECT 1
    FROM analytics_excluded_visitors AS exclusions
    WHERE exclusions.visitor_id = ledger.visitor_id
  ) AS "isExcluded",
  COALESCE(
    (
      SELECT JSON_AGG(
        JSON_BUILD_OBJECT(
          'activeSeconds', page_views.active_seconds,
          'id', page_views.id::TEXT,
          'path', page_views.path,
          'viewedAt', page_views.viewed_at
        )
        ORDER BY page_views.viewed_at, page_views.id
      )
      FROM site_page_views AS page_views
      WHERE page_views.visit_id = ledger.visit_id
    ),
    '[]'::JSON
  ) AS "pageViews",
  COALESCE(
    (
      SELECT JSON_AGG(
        JSON_BUILD_OBJECT(
          'id', visit_events.id::TEXT,
          'eventType', visit_events.event_type,
          'isEnquiryExcluded', ${enquiryExcludedSql},
          'occurredAt', visit_events.occurred_at,
          'pageViewId', visit_events.page_view_id::TEXT,
          'properties', visit_events.properties,
          'source', visit_events.source
        )
        ORDER BY visit_events.occurred_at, visit_events.id
      )
      FROM site_visit_events AS visit_events
      WHERE visit_events.visit_id = ledger.visit_id
    ),
    '[]'::JSON
  ) AS "events"
`;

export const dailyAnalyticsSql = `
WITH ${paidAttributionCtes}
SELECT
${analyticsVisitColumns}
FROM attributed_visits AS ledger
INNER JOIN site_visits AS visit_record
  ON visit_record.id = ledger.visit_id
WHERE ledger.started_at >= (
  $1::DATE::TIMESTAMP AT TIME ZONE 'Australia/Perth'
)
AND ledger.started_at < (
  (($1::DATE + 1)::TIMESTAMP) AT TIME ZONE 'Australia/Perth'
)
AND NOT EXISTS (
  SELECT 1
  FROM analytics_excluded_visitors AS exclusions
  WHERE exclusions.visitor_id = ledger.visitor_id
)
ORDER BY ledger.started_at DESC, ledger.visit_id DESC;
`;

export const monthlyEnquiryAnalyticsSql = `
WITH ${paidAttributionCtes}
SELECT
${analyticsVisitColumns}
FROM attributed_visits AS ledger
INNER JOIN site_visits AS visit_record
  ON visit_record.id = ledger.visit_id
WHERE EXISTS (
  SELECT 1
  FROM site_visit_events AS monthly_events
  WHERE monthly_events.visit_id = ledger.visit_id
    AND monthly_events.event_type IN (
      ${enquiryEventTypesSql}, 'enquiry_failed'
    )
    AND monthly_events.occurred_at >= (
      (($1 || '-01')::DATE::TIMESTAMP) AT TIME ZONE 'Australia/Perth'
    )
    AND monthly_events.occurred_at < (
      (((($1 || '-01')::DATE + INTERVAL '1 month')::TIMESTAMP))
      AT TIME ZONE 'Australia/Perth'
    )
)
AND NOT EXISTS (
  SELECT 1
  FROM analytics_excluded_visitors AS exclusions
  WHERE exclusions.visitor_id = ledger.visitor_id
)
ORDER BY ledger.started_at DESC, ledger.visit_id DESC;
`;

export const monthlyEnquiryMetricsSql = `
WITH ${paidAttributionCtes},
month_bounds AS (
  SELECT
    (($1 || '-01')::DATE::TIMESTAMP AT TIME ZONE 'Australia/Perth') AS start_at,
    (((($1 || '-01')::DATE + INTERVAL '1 month')::TIMESTAMP)
      AT TIME ZONE 'Australia/Perth') AS end_at
),
monthly_paid_visits AS (
  SELECT ledger.visit_id, ledger.reporting_traffic_source
  FROM attributed_visits AS ledger
  CROSS JOIN month_bounds
  WHERE ledger.started_at >= month_bounds.start_at
    AND ledger.started_at < month_bounds.end_at
    AND ledger.traffic_source = 'paid'
    AND ($2::BOOLEAN OR ledger.is_bot IS DISTINCT FROM TRUE)
    AND NOT EXISTS (
      SELECT 1
      FROM analytics_excluded_visitors AS exclusions
      WHERE exclusions.visitor_id = ledger.visitor_id
    )
),
paid_visits AS (
  SELECT visit_id FROM monthly_paid_visits WHERE reporting_traffic_source = 'paid'
),
monthly_enquiries AS (
  SELECT visit_events.occurred_at, ledger.visitor_id
  FROM site_visit_events AS visit_events
  INNER JOIN visit_ledger AS ledger
    ON ledger.visit_id = visit_events.visit_id
  CROSS JOIN month_bounds
  WHERE ${includedEnquirySql}
    AND visit_events.occurred_at >= month_bounds.start_at
    AND visit_events.occurred_at < month_bounds.end_at
    AND ($2::BOOLEAN OR ledger.is_bot IS DISTINCT FROM TRUE)
    AND NOT EXISTS (
      SELECT 1
      FROM analytics_excluded_visitors AS exclusions
      WHERE exclusions.visitor_id = ledger.visitor_id
    )
),
attributed_enquiries AS (
  SELECT paid_history.paid_origin_visit_id AS paid_visit_id
  FROM monthly_enquiries AS enquiry
  LEFT JOIN LATERAL (
    SELECT ledger.paid_origin_visit_id
    FROM attributed_visits AS ledger
    WHERE ledger.visitor_id = enquiry.visitor_id
      -- Repeat visits count as paid history but credit their original paid visit.
      AND ledger.traffic_source = 'paid'
      AND ledger.started_at <= enquiry.occurred_at
      AND ($2::BOOLEAN OR ledger.is_bot IS DISTINCT FROM TRUE)
    ORDER BY ledger.started_at DESC, ledger.visit_id DESC
    LIMIT 1
  ) AS paid_history ON TRUE
)
SELECT
  (SELECT COUNT(*)::INTEGER FROM paid_visits) AS "paidVisits",
  (
    SELECT COUNT(*)::INTEGER FROM monthly_paid_visits
    WHERE reporting_traffic_source = 'repeat_paid'
  ) AS "repeatPaidVisits",
  (
    SELECT COUNT(*)::INTEGER
    FROM attributed_enquiries
    WHERE paid_visit_id IS NOT NULL
  ) AS "paidAttributedEnquiries",
  (
    SELECT COUNT(DISTINCT paid_visits.visit_id)::INTEGER
    FROM paid_visits
    INNER JOIN attributed_enquiries
      ON attributed_enquiries.paid_visit_id = paid_visits.visit_id
  ) AS "paidVisitsWithEnquiry";
`;

// $1 is the last Perth date and $2 the number of days. Identified bots, excluded visitors and
// excluded enquiries are left out. Visits count on their start date, enquiries on their own date.
const overviewCtes = `
${paidAttributionCtes},
overview_days AS (
  SELECT ($1::DATE - day_offset) AS report_date
  FROM GENERATE_SERIES(0, $2::INTEGER - 1) AS day_offset
),
overview_bounds AS (
  SELECT
    (($1::DATE - ($2::INTEGER - 1))::TIMESTAMP AT TIME ZONE 'Australia/Perth') AS start_at,
    (($1::DATE + 1)::TIMESTAMP AT TIME ZONE 'Australia/Perth') AS end_at
),
overview_visits AS (
  SELECT
    ledger.visit_id,
    ledger.visitor_id,
    ledger.visit_number,
    ledger.reporting_traffic_source,
    (ledger.started_at AT TIME ZONE 'Australia/Perth')::DATE AS report_date
  FROM attributed_visits AS ledger
  CROSS JOIN overview_bounds AS bounds
  WHERE ledger.started_at >= bounds.start_at
    AND ledger.started_at < bounds.end_at
    AND ledger.is_bot IS DISTINCT FROM TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM analytics_excluded_visitors AS exclusions
      WHERE exclusions.visitor_id = ledger.visitor_id
    )
),
overview_events AS (
  SELECT
    visit_events.id,
    visit_events.event_type,
    visit_events.occurred_at,
    (visit_events.occurred_at AT TIME ZONE 'Australia/Perth')::DATE AS report_date,
    ledger.visit_id,
    ledger.visitor_id,
    ledger.reporting_traffic_source,
    ledger.landing_path,
    ledger.referrer_host,
    ledger.matched_keyword
  FROM site_visit_events AS visit_events
  INNER JOIN attributed_visits AS ledger
    ON ledger.visit_id = visit_events.visit_id
  CROSS JOIN overview_bounds AS bounds
  WHERE visit_events.event_type IN (${enquiryEventTypesSql}, 'enquiry_failed')
    AND NOT ${enquiryExcludedSql}
    AND visit_events.occurred_at >= bounds.start_at
    AND visit_events.occurred_at < bounds.end_at
    AND ledger.is_bot IS DISTINCT FROM TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM analytics_excluded_visitors AS exclusions
      WHERE exclusions.visitor_id = ledger.visitor_id
    )
)
`;

// Practice totals for a period. Aggregate separately so multiple page views
// and multiple enquiries on the same visit cannot multiply one another.
export const websiteActivitySql = `
WITH ${overviewCtes}
SELECT *
FROM (
  SELECT
    COUNT(DISTINCT visitor_id) AS visitors,
    COUNT(*) AS visits,
    COUNT(*) FILTER (WHERE visit_number > 1) AS "returning",
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'paid') AS paid,
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'repeat_paid') AS "repeatPaid",
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'direct') AS direct,
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'referral') AS referral,
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'internal') AS internal
  FROM overview_visits
) AS traffic
CROSS JOIN (
  SELECT COUNT(*) AS "pageViews", COALESCE(SUM(active_seconds), 0) AS "activeSeconds"
  FROM site_page_views
  INNER JOIN overview_visits USING (visit_id)
) AS pages
CROSS JOIN (
  SELECT
    COUNT(*) FILTER (WHERE event_type = 'enquiry_sent') AS forms,
    COUNT(*) FILTER (WHERE event_type = 'email_link_clicked') AS "emailClicks",
    COUNT(*) FILTER (WHERE event_type = 'phone_link_clicked') AS "phoneClicks",
    COUNT(*) FILTER (WHERE event_type = 'enquiry_failed') AS failures
  FROM overview_events
) AS outcomes;
`;

export const overviewDaysSql = `
WITH ${overviewCtes}
SELECT
  TO_CHAR(days.report_date, 'YYYY-MM-DD') AS "date",
  (
    SELECT COUNT(*)::INTEGER FROM overview_visits AS visit
    WHERE visit.report_date = days.report_date
  ) AS "visits",
  (
    SELECT COUNT(*)::INTEGER FROM overview_visits AS visit
    WHERE visit.report_date = days.report_date
      AND visit.reporting_traffic_source = 'paid'
  ) AS "paidVisits",
  (
    SELECT COUNT(*)::INTEGER FROM overview_events AS enquiry
    WHERE enquiry.report_date = days.report_date
      AND enquiry.event_type <> 'enquiry_failed'
  ) AS "enquiries"
FROM overview_days AS days
ORDER BY days.report_date;
`;

// Failed sends stay in the list so the dashboard can tell whether the visitor tried again.
export const overviewEnquiriesSql = `
WITH ${overviewCtes}
SELECT
  overview_events.id::TEXT AS "eventId",
  overview_events.event_type AS "eventType",
  overview_events.occurred_at AS "occurredAt",
  overview_events.visit_id::TEXT AS "visitId",
  overview_events.visitor_id::TEXT AS "visitorId",
  overview_events.reporting_traffic_source AS "trafficSource",
  overview_events.landing_path AS "landingPath",
  overview_events.referrer_host AS "referrerHost"
FROM overview_events
ORDER BY overview_events.occurred_at DESC, overview_events.id DESC
LIMIT 100;
`;

// The morning email lists one day's outcomes oldest first. Visit and browser IDs stay out of the email.
export const morningEnquiriesSql = `
WITH ${overviewCtes}
SELECT
  event_type AS "eventType",
  occurred_at AS "occurredAt",
  reporting_traffic_source AS "trafficSource",
  referrer_host AS "referrerHost",
  landing_path AS "landingPath",
  matched_keyword AS "matchedKeyword"
FROM overview_events
ORDER BY occurred_at, id;
`;

export const pageViewsAnalyticsSql = `
WITH included_visits AS (
  SELECT ledger.visit_id
  FROM visit_ledger AS ledger
  WHERE ledger.started_at >= (
    $1::DATE::TIMESTAMP AT TIME ZONE 'Australia/Perth'
  )
  AND ledger.started_at < (
    (($2::DATE + 1)::TIMESTAMP) AT TIME ZONE 'Australia/Perth'
  )
  AND ($3::BOOLEAN OR ledger.is_bot IS DISTINCT FROM TRUE)
  AND NOT EXISTS (
    SELECT 1
    FROM analytics_excluded_visitors AS exclusions
    WHERE exclusions.visitor_id = ledger.visitor_id
  )
),
route_counts AS (
  SELECT
    page_views.path,
    SUM(page_views.active_seconds)::INTEGER AS active_seconds,
    COUNT(*)::INTEGER AS page_view_count,
    COUNT(DISTINCT page_views.visit_id)::INTEGER AS visit_count
  FROM site_page_views AS page_views
  INNER JOIN included_visits
    ON included_visits.visit_id = page_views.visit_id
  GROUP BY page_views.path
)
SELECT
  route_counts.path,
  route_counts.active_seconds AS "activeSeconds",
  route_counts.page_view_count AS "pageViews",
  route_counts.visit_count AS "visits",
  (SELECT COUNT(*)::INTEGER FROM included_visits) AS "totalVisits",
  COALESCE((SELECT SUM(active_seconds)::INTEGER FROM route_counts), 0) AS "totalActiveSeconds",
  COALESCE((SELECT SUM(page_view_count)::INTEGER FROM route_counts), 0) AS "totalPageViews"
FROM (SELECT 1) AS report_row
LEFT JOIN route_counts ON TRUE
ORDER BY route_counts.page_view_count DESC NULLS LAST, route_counts.path ASC;
`;

// Both breakdowns count a visit once, regardless of how many pages or enquiries it has.
const visitActivityCtes = `
page_totals AS (
  SELECT
    page_views.visit_id,
    COUNT(*)::INTEGER AS page_views,
    SUM(page_views.active_seconds)::INTEGER AS active_seconds
  FROM site_page_views AS page_views
  INNER JOIN included_visits ON included_visits.visit_id = page_views.visit_id
  GROUP BY page_views.visit_id
),
visit_activity AS (
  SELECT
    included_visits.*,
    COALESCE(page_totals.page_views, 0) AS page_views,
    COALESCE(page_totals.active_seconds, 0) AS active_seconds,
    EXISTS (
      SELECT 1 FROM site_visit_events AS visit_events
      WHERE visit_events.visit_id = included_visits.visit_id
        AND ${includedEnquirySql}
    ) AS has_enquiry
  FROM included_visits
  LEFT JOIN page_totals ON page_totals.visit_id = included_visits.visit_id
)
`;

export const referrersAnalyticsSql = `
WITH ${paidAttributionCtes},
selected_visits AS (
  SELECT
    ledger.visit_id,
    ledger.reporting_traffic_source,
    REGEXP_REPLACE(LOWER(ledger.referrer_host), '^www[.]', '') AS referrer_host
  FROM attributed_visits AS ledger
  WHERE ledger.started_at >= (
    $1::DATE::TIMESTAMP AT TIME ZONE 'Australia/Perth'
  )
  AND ledger.started_at < (
    (($2::DATE + 1)::TIMESTAMP) AT TIME ZONE 'Australia/Perth'
  )
  AND ($3::BOOLEAN OR ledger.is_bot IS DISTINCT FROM TRUE)
  AND NOT EXISTS (
    SELECT 1
    FROM analytics_excluded_visitors AS exclusions
    WHERE exclusions.visitor_id = ledger.visitor_id
  )
),
included_visits AS (
  SELECT
    visit_id,
    CASE
      WHEN referrer_host IS NULL THEN 'No referrer recorded'
      WHEN referrer_host = 'vivecounselling.com.au' THEN 'Internal'
      WHEN referrer_host ~ '^google[.](com|[a-z]{2}|(com|co)[.][a-z]{2})$'
        THEN referrer_host || CASE
          WHEN reporting_traffic_source = 'paid' THEN ' (paid)'
          WHEN reporting_traffic_source = 'repeat_paid' THEN ' (repeat paid)'
          ELSE ' (organic)'
        END
      ELSE referrer_host
    END AS referrer
  FROM selected_visits
),
${visitActivityCtes},
referrer_rows AS (
  SELECT
    referrer,
    COUNT(*)::INTEGER AS visits,
    SUM(page_views)::INTEGER AS "pageViews",
    SUM(active_seconds)::INTEGER AS "activeSeconds",
    COUNT(*) FILTER (WHERE has_enquiry)::INTEGER AS "enquiryVisits"
  FROM visit_activity
  GROUP BY referrer
)
SELECT
  referrer_rows.*,
  COALESCE((SELECT SUM(visits)::INTEGER FROM referrer_rows), 0) AS "totalVisits",
  COALESCE((SELECT SUM("pageViews")::INTEGER FROM referrer_rows), 0) AS "totalPageViews",
  COALESCE((SELECT SUM("activeSeconds")::INTEGER FROM referrer_rows), 0) AS "totalActiveSeconds",
  COALESCE((SELECT SUM("enquiryVisits")::INTEGER FROM referrer_rows), 0) AS "totalEnquiryVisits"
FROM (SELECT 1) AS report_row
LEFT JOIN referrer_rows ON TRUE
ORDER BY referrer_rows.visits DESC NULLS LAST, LOWER(referrer_rows.referrer) COLLATE "C" ASC;
`;

export const keywordAnalyticsSql = `
WITH ${paidAttributionCtes},
included_visits AS (
  SELECT
    ledger.visit_id,
    ledger.visit_number,
    ledger.started_at,
    ledger.reporting_traffic_source,
    NULLIF(LOWER(BTRIM(ledger.matched_keyword)), '') AS keyword,
    ledger.match_type
  FROM attributed_visits AS ledger
  WHERE ledger.started_at >= (
    $1::DATE::TIMESTAMP AT TIME ZONE 'Australia/Perth'
  )
  AND ledger.started_at < (
    (($2::DATE + 1)::TIMESTAMP) AT TIME ZONE 'Australia/Perth'
  )
  AND ledger.traffic_source = 'paid'
  AND ($3::BOOLEAN OR ledger.is_bot IS DISTINCT FROM TRUE)
  AND NOT EXISTS (
    SELECT 1
    FROM analytics_excluded_visitors AS exclusions
    WHERE exclusions.visitor_id = ledger.visitor_id
  )
),
${visitActivityCtes},
keyword_rows AS (
  SELECT
    keyword,
    COUNT(*)::INTEGER AS visits,
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'repeat_paid')::INTEGER AS "repeatPaidVisits",
    COUNT(*) FILTER (WHERE visit_number > 1)::INTEGER AS "returningVisits",
    COUNT(*) FILTER (WHERE has_enquiry)::INTEGER AS "enquiryVisits",
    SUM(page_views)::INTEGER AS "pageViews",
    SUM(active_seconds)::INTEGER AS "activeSeconds",
    MAX(started_at) AS "latestVisitAt",
    COALESCE(
      TO_JSONB(ARRAY_AGG(DISTINCT match_type ORDER BY match_type)
        FILTER (WHERE match_type IS NOT NULL)),
      '[]'::JSONB
    ) AS "matchTypes"
  FROM visit_activity
  WHERE keyword IS NOT NULL
  GROUP BY keyword
),
keyword_totals AS (
  SELECT
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'paid')::INTEGER AS "totalPaidVisits",
    COUNT(*) FILTER (WHERE reporting_traffic_source = 'repeat_paid')::INTEGER AS "totalRepeatPaidVisits",
    COUNT(keyword)::INTEGER AS "taggedVisits",
    COUNT(*) FILTER (WHERE has_enquiry)::INTEGER AS "totalEnquiryVisits",
    COUNT(keyword) FILTER (WHERE has_enquiry)::INTEGER AS "taggedEnquiryVisits",
    COALESCE(SUM(page_views), 0)::INTEGER AS "totalPageViews",
    COALESCE(SUM(active_seconds), 0)::INTEGER AS "totalActiveSeconds"
  FROM visit_activity
)
SELECT keyword_rows.*, keyword_totals.*
FROM keyword_totals
LEFT JOIN keyword_rows ON TRUE
ORDER BY keyword_rows."enquiryVisits" DESC NULLS LAST,
  keyword_rows.visits DESC NULLS LAST,
  keyword_rows.keyword ASC;
`;

export const visitorAnalyticsSql = `
WITH ${paidAttributionCtes}
SELECT
${analyticsVisitColumns}
FROM attributed_visits AS ledger
INNER JOIN site_visits AS visit_record
  ON visit_record.id = ledger.visit_id
WHERE ledger.visitor_id = $1::UUID
ORDER BY ledger.started_at DESC, ledger.visit_id DESC;
`;
