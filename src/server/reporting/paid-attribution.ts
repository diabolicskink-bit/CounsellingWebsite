// Classify against all retained visits before any date, visitor, bot or exclusion
// filter, so a filter never promotes a repeat to a new paid visit.
// traffic_source keeps the view's arrival classification, where 'paid' still covers
// repeats; reporting_traffic_source separates 'repeat_paid'.
// Treat matching GCLIDs and ad details (nulls match) as one paid origin for reporting;
// this does not validate a Google Ads click. Choose the earliest visit, then visit ID.
// A paid visit without a GCLID is always its own origin.
export const paidAttributionCtes = `
paid_origin_visits AS (
  SELECT
    ledger.*,
    CASE
      WHEN ledger.traffic_source <> 'paid' THEN NULL
      WHEN ledger.gclid IS NULL THEN ledger.visit_id
      ELSE FIRST_VALUE(ledger.visit_id) OVER ad_click
    END AS paid_origin_visit_id
  FROM visit_ledger AS ledger
  WINDOW ad_click AS (
    PARTITION BY ledger.gclid, ledger.ad_code, ledger.network_code,
      ledger.matched_keyword, ledger.match_type
    ORDER BY ledger.started_at, ledger.visit_id
  )
),
attributed_visits AS (
  SELECT
    paid_origin_visits.*,
    CASE
      WHEN paid_origin_visit_id <> visit_id THEN 'repeat_paid'
      ELSE traffic_source
    END AS reporting_traffic_source
  FROM paid_origin_visits
)
`;
