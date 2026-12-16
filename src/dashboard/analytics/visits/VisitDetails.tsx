import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  MapPin,
  Monitor,
  Route,
  ScanSearch,
  Smartphone,
  Tablet,
} from "lucide-react";
import {
  isEnquiryEventType,
  type AnalyticsTrafficSource,
  type AnalyticsVisit,
  type AnalyticsVisitEvent,
} from "../../../shared/reporting/reports";
import type { VisitDeviceType } from "../../../shared/visits/clientEnvironment";
import {
  adNetworkDetail,
  botDetail,
  eventDetail,
  eventLabel,
  formatActiveTime,
  keywordMatchDetail,
  socialActionCounts,
  sourceLabel,
  visitJourney,
  visitLocationCompactLabel,
  visitLocationLabel,
  visitorLabel,
} from "./visitFormat";
import { formatTime } from "../../format";
import { enquiryChannels } from "./enquiryOutcomes";
import { journeyLink } from "../journey/journeyNavigation";
import type { JourneyExclusions } from "../journey/useJourneyExclusions";

export const deviceLabels: Record<VisitDeviceType, string> = {
  desktop: "Desktop",
  mobile: "Mobile",
  tablet: "Tablet",
  unknown: "Unknown",
};

export function SourceMark({ source }: { source: AnalyticsTrafficSource }) {
  return (
    <span className={`signal-source signal-source--${source}`}>
      <i aria-hidden="true" />
      {sourceLabel(source)}
    </span>
  );
}

export function BotMark({ visit }: { visit: AnalyticsVisit }) {
  if (!visit.isBot) return null;

  return (
    <span className="signal-bot">
      <Bot aria-hidden="true" size={13} />
      {visit.botName ?? "Unknown bot"}
      {visit.botCategory ? <small>{visit.botCategory}</small> : null}
    </span>
  );
}

export function DeviceIcon({
  deviceType,
  size = 13,
}: {
  deviceType: VisitDeviceType;
  size?: number;
}) {
  if (deviceType === "desktop") return <Monitor aria-hidden="true" size={size} />;
  if (deviceType === "mobile") return <Smartphone aria-hidden="true" size={size} />;
  if (deviceType === "tablet") return <Tablet aria-hidden="true" size={size} />;
  return <CircleHelp aria-hidden="true" size={size} />;
}

export function DeviceMark({ visit }: { visit: AnalyticsVisit }) {
  return (
    <span className={`signal-device signal-device--${visit.deviceType}`}>
      <DeviceIcon deviceType={visit.deviceType} />
      {deviceLabels[visit.deviceType]}
    </span>
  );
}

export function WebDriverMark({ visit }: { visit: AnalyticsVisit }) {
  if (visit.isWebDriver !== true) return null;

  return (
    <span className="signal-webdriver">
      <ScanSearch aria-hidden="true" size={13} />
      WebDriver
    </span>
  );
}

export function LocationMark({ visit }: { visit: AnalyticsVisit }) {
  const isUnknown = visit.locationCountryCode === null;

  return (
    <span
      className={isUnknown ? "signal-location signal-location--unknown" : "signal-location"}
      title={visitLocationLabel(visit)}
    >
      <MapPin aria-hidden="true" size={13} />
      {visitLocationCompactLabel(visit)}
    </span>
  );
}

export function SocialActionMark({ visit }: { visit: AnalyticsVisit }) {
  const counts = socialActionCounts(visit.events);
  if (!counts.total) return null;

  const label = counts.total === 1
    ? counts.instagram ? "Instagram click" : "LinkedIn click"
    : `${counts.total} social clicks`;

  return (
    <span className="signal-social">
      <ExternalLink aria-hidden="true" size={13} />
      {label}
    </span>
  );
}

function JourneyTimeline({
  journey,
  selectedEventId,
  showEnquiryNumbers,
  visit,
}: {
  journey: ReturnType<typeof visitJourney>;
  selectedEventId?: string;
  showEnquiryNumbers: boolean;
  visit: AnalyticsVisit;
}) {
  const pagePathById = new Map(visit.pageViews.map((pageView) => [pageView.id, pageView.path]));

  return (
    <ol>
      {journey.map((item, index) => {
        const number = String(index + 1).padStart(2, "0");
        if (item.kind === "page") {
          return (
            <li className="signal-journey__page" key={`page-${item.id}`}>
              <span>{number}</span>
              <time dateTime={item.occurredAt}>{formatTime(item.occurredAt)}</time>
              <div>
                <strong>{item.path}</strong>
                <small>{item.activeSeconds ? `${formatActiveTime(item.activeSeconds)} active` : "Active time not recorded"}</small>
              </div>
            </li>
          );
        }

        const isSelected = item.id === selectedEventId;
        const detail = eventDetail(item.visitEvent);
        const pagePath = item.visitEvent.pageViewId
          ? pagePathById.get(item.visitEvent.pageViewId)
          : null;

        return (
          <li
            aria-current={isSelected ? "true" : undefined}
            className={isSelected
              ? "signal-journey__event signal-journey__event--selected"
              : "signal-journey__event"}
            id={isSelected ? `selected-event-${item.id}` : undefined}
            key={`event-${item.id}`}
          >
            <span>{showEnquiryNumbers && isEnquiryEventType(item.visitEvent.eventType) ? number : "EV"}</span>
            <time dateTime={item.occurredAt}>{formatTime(item.occurredAt)}</time>
            <div>
              <strong>{eventLabel(item.visitEvent)}</strong>
              {item.visitEvent.isEnquiryExcluded ? <small>Excluded from enquiry reporting</small> : null}
              {detail || pagePath ? (
                <small>{[detail, pagePath].filter(Boolean).join(" · ")}</small>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const gclidCopyLabels = {
  copied: "GCLID copied",
  error: "Try copying again",
  idle: "Copy GCLID",
} as const;

type GclidCopyState = keyof typeof gclidCopyLabels;

function VisitRequestDetails({ visit }: { visit: AnalyticsVisit }) {
  const [gclidCopyState, setGclidCopyState] = useState<GclidCopyState>("idle");

  const copyGclid = async () => {
    if (!visit.gclid) return;

    try {
      if (!navigator.clipboard) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(visit.gclid);
      setGclidCopyState("copied");
    } catch {
      setGclidCopyState("error");
    }
  };

  const gclidCopyLabel = visit.gclid ? gclidCopyLabels[gclidCopyState] : "No GCLID recorded";

  return (
    <details
      className="signal-request-details"
      onToggle={(event) => {
        if (!event.currentTarget.open) setGclidCopyState("idle");
      }}
    >
      <summary>
        <span>
          <ScanSearch aria-hidden="true" size={16} />
          <strong>Request details</strong>
        </span>
        <ChevronDown aria-hidden="true" size={17} />
      </summary>
      <div className="signal-request-details__body">
        <dl>
          <div><dt>Coarse location</dt><dd>{visitLocationLabel(visit)}</dd></div>
          <div><dt>Device</dt><dd>{deviceLabels[visit.deviceType]}</dd></div>
          <div>
            <dt>navigator.webdriver</dt>
            <dd>{visit.isWebDriver === null ? "Not reported" : String(visit.isWebDriver)}</dd>
          </div>
          <div className="signal-request-details__agent">
            <dt>User-Agent</dt>
            <dd><code>{visit.userAgent ?? "Not recorded"}</code></dd>
          </div>
        </dl>
        <div className="signal-request-details__gclid">
          <span>
            <strong>Google click ID</strong>
            <small>{visit.gclid ? "Copy the stored ID for troubleshooting or lookup." : "This visit has no stored GCLID."}</small>
          </span>
          <button disabled={!visit.gclid} onClick={copyGclid} type="button">
            {gclidCopyState === "copied"
              ? <CircleCheck aria-hidden="true" size={16} />
              : <Copy aria-hidden="true" size={16} />}
            <span aria-live="polite">{gclidCopyLabel}</span>
          </button>
        </div>
      </div>
    </details>
  );
}

export function EnquiryExclusionButton({ exclusions, timeline, visitEvent }: {
  exclusions: JourneyExclusions;
  timeline?: { number?: string; selected: boolean };
  visitEvent: AnalyticsVisitEvent;
}) {
  const { eventType, id, isEnquiryExcluded, occurredAt } = visitEvent;
  if (!isEnquiryEventType(eventType)) return null;

  const Icon = isEnquiryExcluded ? Eye : EyeOff;
  const action = isEnquiryExcluded ? "Restore" : "Exclude";
  const label = timeline ? `${action} ${enquiryChannels[eventType]} enquiry` : `${action} this enquiry`;
  const status = exclusions.enquiryStatus(id);
  return (
    <button
      aria-current={timeline?.selected ? "true" : undefined}
      className={timeline ? "signal-enquiry-action" : "journey-path__exclusion"}
      disabled={exclusions.disabled}
      onClick={() => exclusions.toggleEnquiry(visitEvent)}
      type="button"
    >
      {timeline?.number ? <span>{timeline.number}</span> : null}
      <Icon aria-hidden="true" size={16} />
      {status === "saving" ? "Saving…" : label}
      {timeline ? <time dateTime={occurredAt}>{formatTime(occurredAt)}</time> : null}
      {status === "error" ? <small className="signal-exclusion-error" role="alert">Save failed. Try again.</small> : null}
    </button>
  );
}

type VisitDetailPanelProps = {
  detailId: string;
  exclusions?: JourneyExclusions;
  journeyReturnLabel?: string;
  selectedEventId?: string;
  visit: AnalyticsVisit;
};

export function VisitDetailPanel({
  detailId,
  exclusions,
  journeyReturnLabel,
  selectedEventId,
  visit,
}: VisitDetailPanelProps) {
  const journey = visitJourney(visit);
  const enquiries = exclusions ? journey.flatMap((item, index) => {
    if (item.kind !== "event" || !isEnquiryEventType(item.visitEvent.eventType)) return [];
    return [{
      number: String(index + 1).padStart(2, "0"),
      visitEvent: item.visitEvent,
    }];
  }) : [];
  const showEnquiryNumbers = enquiries.length > 1;

  return (
    <div className="signal-event-detail" id={detailId}>
      <div className="signal-event-detail__main">
        <section className="signal-event-detail__journey" aria-labelledby={`${detailId}-journey`}>
          <header>
            <h3 id={`${detailId}-journey`}>Timeline</h3>
            <span>
              <Route aria-hidden="true" size={15} />
              {journey.length} {journey.length === 1 ? "moment" : "moments"} in order
            </span>
          </header>
          <JourneyTimeline
            journey={journey}
            selectedEventId={selectedEventId}
            showEnquiryNumbers={showEnquiryNumbers}
            visit={visit}
          />
        </section>

        <aside
          aria-labelledby={`${detailId}-attribution`}
          className="signal-event-detail__attribution"
        >
          <header>
            <h3 id={`${detailId}-attribution`}>Attribution</h3>
          </header>
          <dl>
            <div><dt>Referrer</dt><dd>{visit.referrerUrl ?? "None recorded"}</dd></div>
            <div><dt>Ad / network</dt><dd>{adNetworkDetail(visit)}</dd></div>
            <div><dt>Keyword / match</dt><dd>{keywordMatchDetail(visit)}</dd></div>
            {visit.isBot ? <div><dt>Bot classification</dt><dd>{botDetail(visit)}</dd></div> : null}
          </dl>
        </aside>
      </div>

      <footer className="signal-event-detail__utilities">
        <VisitRequestDetails visit={visit} />
        {exclusions && enquiries.map(({ number, visitEvent }) => (
          <EnquiryExclusionButton
            exclusions={exclusions}
            key={visitEvent.id}
            timeline={{ number: showEnquiryNumbers ? number : undefined, selected: visitEvent.id === selectedEventId }}
            visitEvent={visitEvent}
          />
        ))}
        {journeyReturnLabel ? (
          <Link
            aria-label={`Open the journey for ${visitorLabel(visit.visitorId)}`}
            className="signal-event-detail__visitor-action"
            {...journeyLink({ visitId: visit.id, visitorId: visit.visitorId }, journeyReturnLabel)}
          >
            Visitor journey
            <ChevronRight aria-hidden="true" size={17} />
          </Link>
        ) : null}
      </footer>
    </div>
  );
}
