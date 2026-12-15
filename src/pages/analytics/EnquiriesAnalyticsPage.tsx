import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CircleCheck,
  CircleX,
  Mail,
  PhoneCall,
  Radio,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  getPerthDateKey,
  getPerthMonthKey,
  isAnalyticsEnquiryExclusionUpdateApiResponse,
  isAnalyticsMonthKey,
  isEnquiryEventType,
  type AnalyticsVisit,
  type AnalyticsVisitEvent,
  type MonthlyAnalyticsReport,
} from "../../contracts/analyticsContract";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { MonthControls } from "./AnalyticsControls";
import {
  enquiryOptionForEvent,
  eventDetail,
  eventLabel,
  formatDate,
  formatMonth,
  formatTime,
  visitLocationCompactLabel,
  visitorLabel,
} from "./analyticsFormatters";
import { AnalyticsShell, ReportState } from "./AnalyticsShell";
import { getMonthlyEnquiries } from "./monthlyEnquiries";
import {
  adjustPaidVisitCostCents,
  formatPaidVisitCostInput,
  maxPaidVisitCostCents,
  parsePaidVisitCostCents,
} from "./paidVisitCost";
import VisitorHistory from "./VisitorHistory";
import useAnalyticsReport from "./useAnalyticsReport";

const defaultPaidVisitCostCents = 310;
const costFormatter = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
});

const contactEnquiryOutcomes = {
  email_link_clicked: {
    detail: "Email address clicked",
    Icon: Mail,
    label: "Email enquiry",
    status: "email",
  },
  phone_link_clicked: {
    detail: "Phone number clicked",
    Icon: PhoneCall,
    label: "Phone enquiry",
    status: "phone",
  },
};

function EnquiryListItem({
  onOpenEnquiry,
  onUpdateExclusion,
  savingEventId,
  visit,
  visitEvent,
}: {
  onOpenEnquiry: (visit: AnalyticsVisit, visitEvent: AnalyticsVisitEvent) => void;
  onUpdateExclusion: (visitEvent: AnalyticsVisitEvent) => void;
  savingEventId: string | null;
  visit: AnalyticsVisit;
  visitEvent: AnalyticsVisitEvent;
}) {
  const contactOutcome = visitEvent.eventType === "email_link_clicked"
    || visitEvent.eventType === "phone_link_clicked"
    ? contactEnquiryOutcomes[visitEvent.eventType]
    : null;
  const wasSent = visitEvent.eventType === "enquiry_sent";
  const Icon = contactOutcome?.Icon ?? (wasSent ? CircleCheck : CircleX);
  const status = contactOutcome?.status ?? (wasSent ? "sent" : "failed");
  const label = contactOutcome?.label ?? eventLabel(visitEvent);
  const detail = contactOutcome?.detail ?? (
    [enquiryOptionForEvent(visit, visitEvent), eventDetail(visitEvent)]
      .filter(Boolean).join(" \u00b7 ") || "Contact form"
  );
  const dateKey = getPerthDateKey(new Date(visitEvent.occurredAt));
  const exclusionLabel = visitEvent.isEnquiryExcluded ? "Restore enquiry" : "Exclude enquiry";

  return (
    <li className={visitEvent.isEnquiryExcluded ? "monthly-enquiries__row--excluded" : undefined}>
      <button
        className="signal-report__list-button"
        onClick={() => onOpenEnquiry(visit, visitEvent)}
        type="button"
      >
        <span className={`signal-report__status signal-report__status--${status}`}>
          <Icon size={contactOutcome ? 18 : 19} />
        </span>
        <span className="monthly-enquiries__date">
          <strong>{formatDate(dateKey, true)}</strong>
          <time dateTime={visitEvent.occurredAt}>{formatTime(visitEvent.occurredAt)}</time>
        </span>
        <span className="monthly-enquiries__outcome">
          <strong>{label}</strong>
          <small>{detail}</small>
          {visitEvent.isEnquiryExcluded ? <small>Excluded from enquiry reporting</small> : null}
        </span>
        <span className="monthly-enquiries__visitor">
          <strong>{visitorLabel(visit.visitorId)}</strong>
          <small>
            {visitLocationCompactLabel(visit)} {"\u00b7"} Visit {visit.visitNumber} of {visit.totalVisits}
          </small>
        </span>
        <ChevronRight size={18} />
      </button>
      {isEnquiryEventType(visitEvent.eventType) ? (
        <div className="monthly-enquiries__actions">
          <button
            disabled={savingEventId !== null}
            onClick={() => onUpdateExclusion(visitEvent)}
            type="button"
          >
            {savingEventId === visitEvent.id ? "Saving…" : exclusionLabel}
          </button>
        </div>
      ) : null}
    </li>
  );
}

// Typed amounts stay local until applied, so partial entries never reach the estimate.
function PaidVisitCostControl({
  costInCents,
  onCostChange,
}: {
  costInCents: number;
  onCostChange: (costInCents: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const draftCents = draft === null ? null : parsePaidVisitCostCents(draft);
  // Steps continue from a valid draft; an invalid draft gives way to the applied amount.
  const adjustableCents = draftCents ?? costInCents;
  const inputValue = draft ?? formatPaidVisitCostInput(costInCents);

  function commitDraft() {
    if (draftCents !== null) onCostChange(draftCents);
    setDraft(null);
  }

  function adjust(changeInCents: -1 | 1) {
    onCostChange(adjustPaidVisitCostCents(adjustableCents, changeInCents));
    setDraft(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      // Blurring applies the draft through the same path as leaving the field.
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDraft(null);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      adjust(event.key === "ArrowUp" ? 1 : -1);
    }
  }

  return (
    <>
      <dt className="monthly-enquiries__cpc-label">
        <label htmlFor="paid-visit-cost">Avg CPC</label>
      </dt>
      <dd className="monthly-enquiries__cost-control">
        <span className="monthly-enquiries__cost-value">
          <span aria-hidden="true">$</span>
          <input
            autoComplete="off"
            id="paid-visit-cost"
            inputMode="decimal"
            onBlur={commitDraft}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={handleKeyDown}
            style={{ width: `${Math.max(inputValue.length, 1)}ch` }}
            title="Cost per paid visit in AUD. Enter or leave the field to apply; Escape to cancel."
            type="text"
            value={inputValue}
          />
        </span>
        <span className="monthly-enquiries__cost-arrows">
          <button
            disabled={adjustableCents === maxPaidVisitCostCents}
            onClick={() => adjust(1)}
            title="Increase cost per paid visit by one cent"
            type="button"
          >
            <ArrowUp size={16} />
          </button>
          <button
            disabled={adjustableCents === 0}
            onClick={() => adjust(-1)}
            title="Decrease cost per paid visit by one cent"
            type="button"
          >
            <ArrowDown size={16} />
          </button>
        </span>
      </dd>
    </>
  );
}

function MonthlyEnquiries({
  currentMonth,
  includeBots,
  onMonthChange,
  onOpenEnquiry,
  onPaidVisitCostChange,
  onShowExcludedChange,
  onUpdateExclusion,
  paidVisitCostCents,
  report,
  savingEventId,
  showExcluded,
}: {
  currentMonth: string;
  includeBots: boolean;
  onMonthChange: (month: string) => void;
  onOpenEnquiry: (visit: AnalyticsVisit, visitEvent: AnalyticsVisitEvent) => void;
  onPaidVisitCostChange: (costInCents: number) => void;
  onShowExcludedChange: (show: boolean) => void;
  onUpdateExclusion: (visitEvent: AnalyticsVisitEvent) => void;
  paidVisitCostCents: number;
  report: MonthlyAnalyticsReport;
  savingEventId: string | null;
  showExcluded: boolean;
}) {
  const {
    month: monthKey,
    paidAttributedEnquiries,
    paidVisits,
    paidVisitsWithEnquiry,
    repeatPaidVisits,
    visits,
  } = report;
  const { rows, summary, excludedCount } = useMemo(
    () => getMonthlyEnquiries(visits, monthKey, includeBots),
    [includeBots, monthKey, visits],
  );
  const visibleRows = showExcluded ? rows : rows.filter(({ visitEvent }) => !visitEvent.isEnquiryExcluded);
  const paidVisitEnquiryRate = paidVisits > 0
    ? Math.round((paidVisitsWithEnquiry / paidVisits) * 1000) / 10
    : null;
  const paidVisitCost = paidVisitCostCents / 100;
  const formattedPaidVisitCost = costFormatter.format(paidVisitCost);
  // Paid history may predate this month, so use the report's attribution count.
  const averageCostPerEnquiry = paidAttributedEnquiries > 0
    ? (paidVisits * paidVisitCost) / paidAttributedEnquiries
    : null;

  return (
    <>
      <section className="signal-report__overview">
        <div className="signal-report__intro">
          <p className="signal-kicker">Calendar month</p>
          <h1>{formatMonth(monthKey)}</h1>
          <p>Recorded phone and email enquiries and sent or failed contact-form outcomes in Australia/Perth time.</p>
        </div>
        <MonthControls currentMonth={currentMonth} monthKey={monthKey} onMonthChange={onMonthChange} />

        <dl className="signal-report__summary monthly-enquiries__summary">
          {[
            { label: "Enquiries", count: summary.enquiries },
            { label: "Form Enquiries", count: summary.form },
            { label: "Phone Enquiries", count: summary.phone },
            { label: "Email Enquiries", count: summary.email },
          ].map(({ label, count }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{String(count).padStart(2, "0")}</dd>
            </div>
          ))}
        </dl>
        <dl className="signal-report__summary monthly-enquiries__paid-summary">
          <div>
            <dt>Paid visits</dt>
            <dd>
              {paidVisits}
              <small>{repeatPaidVisits} repeat paid {repeatPaidVisits === 1 ? "visit" : "visits"}</small>
            </dd>
          </div>
          <div><dt>Enquiries with paid history</dt><dd>{paidAttributedEnquiries}</dd></div>
          <div>
            <dt>Paid visit enquiry rate</dt>
            <dd>{paidVisitEnquiryRate === null ? "N/A" : `${paidVisitEnquiryRate}%`}</dd>
          </div>
          <div className="monthly-enquiries__cost-card">
            <dt className="monthly-enquiries__cpe-label">Avg CPE</dt>
            <dd className="monthly-enquiries__cost-result">
              {averageCostPerEnquiry === null ? "N/A" : costFormatter.format(averageCostPerEnquiry)}
            </dd>
            <PaidVisitCostControl costInCents={paidVisitCostCents} onCostChange={onPaidVisitCostChange} />
          </div>
        </dl>
      </section>

      <section className="signal-report__section">
        <header className="signal-report__section-header">
          <div>
            <p className="signal-kicker">Newest first</p>
            <h2>Enquiries</h2>
          </div>
          <span>{visibleRows.length} {visibleRows.length === 1 ? "record" : "records"}</span>
        </header>

        <div className="monthly-enquiries__exclusion-controls">
          <label>
            <input
              checked={showExcluded}
              onChange={(event) => onShowExcludedChange(event.target.checked)}
              type="checkbox"
            />
            Show excluded ({excludedCount})
          </label>
        </div>

        {visibleRows.length ? (
          <ol className="signal-report__list monthly-enquiries__list">
            {visibleRows.map(({ visit, visitEvent }) => (
              <EnquiryListItem
                key={visitEvent.id}
                onOpenEnquiry={onOpenEnquiry}
                onUpdateExclusion={onUpdateExclusion}
                savingEventId={savingEventId}
                visit={visit}
                visitEvent={visitEvent}
              />
            ))}
          </ol>
        ) : (
          <div className="signal-stream__empty">
            <Radio size={30} />
            <h3>No enquiries to show</h3>
            <p>
              {excludedCount
                ? "Use Show excluded to review or restore excluded enquiries."
                : `No phone or email enquiries or contact-form outcomes were recorded in ${formatMonth(monthKey)}.`}
            </p>
          </div>
        )}
      </section>

      <p className="signal-footnote">
        Phone and email enquiries are recorded when their contact links are clicked; this does not confirm that a call was placed or an email was sent.
        Each form outcome appears as one row, so a failed submission followed by a retry appears twice.
        Excluded enquiries are omitted from counts, rates and cost estimates, even when shown here. Their visits and journey events remain recorded.
        Paid visits started in the selected month and exclude repeat visits with the same GCLID and ad details.
        Enquiries with paid history occurred this month after a paid or repeat paid visit by the same browser, including visits from earlier months.
        The rate is the share of this month's paid visits credited with an enquiry this month; each enquiry uses the latest preceding paid history, with repeat visits credited to their original paid visit.
        Average cost per enquiry is this month's paid visits at {formattedPaidVisitCost} each, divided by enquiries with paid history. Repeat paid visits add no estimated cost; this is not a verified Google Ads click count.{" "}
        {includeBots ? "Bot visits are included in this view." : "Visits identified as bots are excluded; unclassified records are treated as visits."}
      </p>
    </>
  );
}

async function saveEnquiryExclusion(eventId: string, excluded: boolean) {
  const response = await fetch("/api/analytics/enquiry-exclusions", {
    body: JSON.stringify({ eventId, excluded }),
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    method: "PUT",
  });
  const body: unknown = await response.json();
  if (
    !response.ok
    || !isAnalyticsEnquiryExclusionUpdateApiResponse(body)
    || body.data.eventId !== eventId
    || body.data.isExcluded !== excluded
  ) {
    throw new Error("Enquiry exclusion update failed.");
  }
}

export default function EnquiriesAnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [currentMonth, setCurrentMonth] = useState(getPerthMonthKey);
  // Page state survives month/filter/journey changes and resets when the page is reopened.
  const [paidVisitCostCents, setPaidVisitCostCents] = useState(defaultPaidVisitCostCents);
  // A report refresh or journey navigation must not discard an in-flight save or its error.
  const [savingEventId, setSavingEventId] = useState<string | null>(null);
  const [exclusionError, setExclusionError] = useState<string | null>(null);
  const requestedMonth = searchParams.get("month");
  const monthKey = isAnalyticsMonthKey(requestedMonth) && requestedMonth <= currentMonth
    ? requestedMonth
    : currentMonth;
  const includeBots = searchParams.get("bots") === "include";
  const showExcluded = searchParams.get("excluded") === "show";
  const requestedVisitorId = searchParams.get("visitor");
  const focusedVisitId = searchParams.get("visit");
  const focusedEventId = searchParams.get("event");
  const expectedType = requestedVisitorId ? "visitor" : "monthly";
  const requestUrl = requestedVisitorId
    ? `/api/analytics?visitor=${encodeURIComponent(requestedVisitorId)}`
    : `/api/analytics?month=${encodeURIComponent(monthKey)}${includeBots ? "&bots=include" : ""}`;
  const { report, retry, status } = useAnalyticsReport(requestUrl, expectedType);

  useDocumentMetadata(
    "Enquiries | Vive Analytics",
    "Private monthly enquiry analytics for Vive Counselling.",
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [requestedVisitorId]);

  function refreshReport() {
    setCurrentMonth(getPerthMonthKey());
    retry();
  }

  async function updateExclusion(visitEvent: AnalyticsVisitEvent) {
    if (savingEventId) return;
    setSavingEventId(visitEvent.id);
    setExclusionError(null);

    try {
      await saveEnquiryExclusion(visitEvent.id, !visitEvent.isEnquiryExcluded);
      // Refresh whichever report is now open, including its server-calculated attribution totals.
      retry();
    } catch {
      setExclusionError("Could not save the enquiry exclusion. Please try again.");
    } finally {
      setSavingEventId(null);
    }
  }

  function updateIncludeBots(nextIncludeBots: boolean) {
    const nextParams = new URLSearchParams(searchParams);
    if (nextIncludeBots) nextParams.set("bots", "include");
    else nextParams.delete("bots");
    setSearchParams(nextParams);
  }

  function enquiryContextParams(selectedMonth = monthKey) {
    const nextParams = new URLSearchParams();
    if (includeBots) nextParams.set("bots", "include");
    if (showExcluded) nextParams.set("excluded", "show");
    if (selectedMonth !== currentMonth) nextParams.set("month", selectedMonth);
    return nextParams;
  }

  function updateMonth(nextMonth: string) {
    if (!isAnalyticsMonthKey(nextMonth) || nextMonth > currentMonth) return;
    setSearchParams(enquiryContextParams(nextMonth));
  }

  function updateShowExcluded(show: boolean) {
    const nextParams = new URLSearchParams(searchParams);
    if (show) nextParams.set("excluded", "show");
    else nextParams.delete("excluded");
    setSearchParams(nextParams);
  }

  function openEnquiry(visit: AnalyticsVisit, visitEvent: AnalyticsVisitEvent) {
    const nextParams = enquiryContextParams();
    nextParams.set("event", visitEvent.id);
    nextParams.set("visitor", visit.visitorId);
    nextParams.set("visit", visit.id);
    setSearchParams(nextParams);
  }

  function closeVisitor() {
    setSearchParams(enquiryContextParams());
  }

  return (
    <AnalyticsShell
      detailTitle={requestedVisitorId
        ? (focusedEventId ? "Enquiry journey" : "Visitor history")
        : "Monthly enquiries"}
      includeBots={includeBots}
      onIncludeBotsChange={updateIncludeBots}
      onRefresh={refreshReport}
      showBotControl
      status={status}
    >
      {exclusionError ? <p className="monthly-enquiries__exclusion-error" role="alert">{exclusionError}</p> : null}
      {status !== "ready" ? (
        <ReportState onRetry={refreshReport} status={status} />
      ) : report?.type === "visitor" ? (
        <VisitorHistory
          backLabel={`${formatMonth(monthKey)} enquiries`}
          focusedEventId={focusedEventId}
          focusedVisitId={focusedVisitId}
          includeBots={includeBots}
          onBack={closeVisitor}
          report={report}
        />
      ) : report?.type === "monthly" ? (
        <MonthlyEnquiries
          currentMonth={currentMonth}
          includeBots={includeBots}
          onMonthChange={updateMonth}
          onOpenEnquiry={openEnquiry}
          onPaidVisitCostChange={setPaidVisitCostCents}
          onShowExcludedChange={updateShowExcluded}
          onUpdateExclusion={updateExclusion}
          paidVisitCostCents={paidVisitCostCents}
          report={report}
          savingEventId={savingEventId}
          showExcluded={showExcluded}
        />
      ) : null}
    </AnalyticsShell>
  );
}
