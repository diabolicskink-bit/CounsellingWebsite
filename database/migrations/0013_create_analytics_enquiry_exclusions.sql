BEGIN;

CREATE TABLE analytics_excluded_enquiries (
  event_id UUID PRIMARY KEY REFERENCES site_visit_events(id) ON DELETE CASCADE,
  excluded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMENT ON TABLE analytics_excluded_enquiries IS
  'Individual enquiry events manually excluded from private enquiry counts, while retaining their visit and event history.';

COMMIT;
