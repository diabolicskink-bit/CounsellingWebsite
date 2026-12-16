import { useMemo, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Radio } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { getPerthMonthKey, isMonthKey } from "../../shared/dates";
import type { MonthlyAnalyticsReport } from "../../shared/reporting/reports";
import useDocumentMetadata from "../../app/useDocumentMetadata";
import { MonthControls } from "./AnalyticsControls";
import {
  enquiryOptionForEvent,
  eventDetail,
  eventLabel,
  outcomeDisplay,
  visitLocationCompactLabel,
  visitorLabel,
} from "../visits/visitFormat";
import { formatMonth, formatPerthDate, formatTime } from "../format";
import { AnalyticsShell, ReportState } from "../AnalyticsShell";
import type { EnquiryOutcome } from "../visits/enquiryOutcomes";
import { journeyLink } from "../journey/journeyNavigation";
import { getMonthlyEnquiries } from "./monthlyEnquiries";
import {
  adjustPaidVisitCostCents,
  formatPaidVisitCostInput,
  maxPaidVisitCostCents,
  parsePaidVisitCostCents,
} from "./paidVisitCost";
import useAnalyticsReport from "./useAnalyticsReport";

const defaultPaidVisitCostCents = 310;
const paidVisitCostParam = "cpc";
const costFormatter = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
});

// Contact links have a fixed description; form outcomes describe the submission instead.
const contactLinkDetails: Partial<Record<EnquiryOutcome["kind"], string>> = {
  email: "Email address clicked",
  phone: "Phone number clicked",
};

function EnquiryListItem({
  outcome: { kind, visit, visitEvent },
  returnLabel,
}: {
  outcome: EnquiryOutcome;
  returnLabel: string;
}) {
  const { Icon, label } = outcomeDisplay[kind];
  const linkDetail = contactLinkDetails[kind];
  const status = kind === "form" ? "sent" : kind;
  const detail = linkDetail ?? (
    [enquiryOptionForEvent(visit, visitEvent), eventDetail(visitEvent)].filter(Boolean).join(" · ") || "Contact form"
  );

  return (
    <li className={visitEvent.isEnquiryExcluded ? "monthly-enquiries__row--excluded" : undefined}>
      <Link
        className="signal-report__list-link"
        {...journeyLink({ eventId: visitEvent.id, visitId: visit.id, visitorId: visit.visitorId }, returnLabel)}
      >
        <span className={`signal-report__status signal-report__status--${status}`}>
          <Icon size={linkDetail ? 18 : 19} />
        </span>
        <span className="monthly-enquiries__date">
          <strong>{formatPerthDate(visitEvent.occurredAt)}</strong>
          <time dateTime={visitEvent.occurredAt}>{formatTime(visitEvent.occurredAt)}</time>
        </span>
        <span className="monthly-enquiries__outcome">
          <strong>{linkDetail ? label : eventLabel(visitEvent)}</strong>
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
      </Link>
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
  onPaidVisitCostChange,
  onShowExcludedChange,
  paidVisitCostCents,
  report,
  showExcluded,
}: {
  currentMonth: string;
  includeBots: boolean;
  onMonthChange: (month: string) => void;
  onPaidVisitCostChange: (costInCents: number) => void;
  onShowExcludedChange: (show: boolean) => void;
  paidVisitCostCents: number;
  report: MonthlyAnalyticsReport;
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
  const monthLabel = formatMonth(monthKey);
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
          <h1>{monthLabel}</h1>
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

        <label className="monthly-enquiries__show-excluded">
          <input
            checked={showExcluded}
            onChange={(event) => onShowExcludedChange(event.target.checked)}
            type="checkbox"
          />
          Show excluded ({excludedCount})
        </label>

        {visibleRows.length ? (
          <ol className="signal-report__list monthly-enquiries__list">
            {visibleRows.map((outcome) => (
              <EnquiryListItem
                key={outcome.visitEvent.id}
                outcome={outcome}
                returnLabel={`${monthLabel} enquiries`}
              />
            ))}
          </ol>
        ) : (
          <div className="signal-stream__empty">
            <Radio size={30} />
            <h3>No enquiries to show</h3>
            <p>
              {excludedCount
                ? "Select Show excluded, then open an enquiry to review or restore it."
                : `No phone or email enquiries or contact-form outcomes were recorded in ${monthLabel}.`}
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

export default function EnquiriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [currentMonth, setCurrentMonth] = useState(getPerthMonthKey);
  const requestedMonth = searchParams.get("month");
  const monthKey = isMonthKey(requestedMonth) && requestedMonth <= currentMonth
    ? requestedMonth
    : currentMonth;
  const includeBots = searchParams.get("bots") === "include";
  const showExcluded = searchParams.get("excluded") === "show";
  // The URL keeps the cost across month, filter and journey changes; reopening the page resets it.
  const paidVisitCostCents = parsePaidVisitCostCents(searchParams.get(paidVisitCostParam) ?? "")
    ?? defaultPaidVisitCostCents;
  const { report, retry, status } = useAnalyticsReport(
    `/api/analytics?month=${encodeURIComponent(monthKey)}${includeBots ? "&bots=include" : ""}`,
    "monthly",
  );

  useDocumentMetadata(
    "Enquiries | Vive Analytics",
    "Private monthly enquiry analytics for Vive Counselling.",
  );

  function refreshReport() {
    setCurrentMonth(getPerthMonthKey());
    retry();
  }

  function updateParam(name: string, value: string | null) {
    const nextParams = new URLSearchParams(searchParams);
    if (value === null) nextParams.delete(name);
    else nextParams.set(name, value);
    // Repeated one-cent adjustments should use a single history entry.
    setSearchParams(nextParams, { replace: name === paidVisitCostParam });
  }

  function updateMonth(nextMonth: string) {
    if (!isMonthKey(nextMonth) || nextMonth > currentMonth) return;
    updateParam("month", nextMonth === currentMonth ? null : nextMonth);
  }

  function updatePaidVisitCost(costInCents: number) {
    const value = costInCents === defaultPaidVisitCostCents ? null : formatPaidVisitCostInput(costInCents);
    updateParam(paidVisitCostParam, value);
  }

  return (
    <AnalyticsShell
      detailTitle="Monthly enquiries"
      includeBots={includeBots}
      onIncludeBotsChange={(include) => updateParam("bots", include ? "include" : null)}
      onRefresh={refreshReport}
      status={status}
    >
      {status !== "ready" ? (
        <ReportState onRetry={refreshReport} status={status} />
      ) : report ? (
        <MonthlyEnquiries
          currentMonth={currentMonth}
          includeBots={includeBots}
          onMonthChange={updateMonth}
          onPaidVisitCostChange={updatePaidVisitCost}
          onShowExcludedChange={(show) => updateParam("excluded", show ? "show" : null)}
          paidVisitCostCents={paidVisitCostCents}
          report={report}
          showExcluded={showExcluded}
        />
      ) : null}
    </AnalyticsShell>
  );
}
