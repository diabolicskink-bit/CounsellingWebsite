import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import type { UpcomingAppointment } from "../../server/zanda/client";
import { formatDate } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";
import type { AnalyticsReportStatus } from "./useAnalyticsReport";

function clientLabel(client: UpcomingAppointment["clients"][number]) {
  const name = client?.name ?? "Name unavailable";
  const details = [client?.clientType, client?.timeZone].filter(Boolean).join(", ");
  return details ? `${name} (${details})` : name;
}

export default function OverviewPage() {
  useDocumentMetadata("Overview | Vive Analytics", "Private overview for Vive Counselling.", "noindex, nofollow");
  const [appointments, setAppointments] = useState<UpcomingAppointment[]>([]);
  const [status, setStatus] = useState<AnalyticsReportStatus>("loading");
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    if (status !== "loading") return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const url = showRaw ? "/api/analytics/appointments?raw=1" : "/api/analytics/appointments";
        const response = await fetch(url, { signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (!Array.isArray(body?.appointments)) throw new Error();
        if (signal.aborted) return;
        setAppointments(body.appointments);
        setStatus("ready");
      } catch {
        if (!signal.aborted) setStatus("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [status, showRaw]);

  function toggleRaw() {
    if (showRaw && status === "ready") {
      setAppointments(appointments.map(({ raw, ...summary }) => summary));
    } else {
      setStatus("loading");
    }
    setShowRaw(!showRaw);
  }

  return (
    <AnalyticsShell detailTitle="Overview" status={status} onRefresh={() => setStatus("loading")}>
      <div className="signal-report__intro">
        <p className="signal-kicker">{formatDate(getPerthDateKey())}</p>
        <h1>Overview</h1>
      </div>
      <section>
        <h2>Appointments for the next 7 days (Perth time)</h2>
        <button type="button" onClick={toggleRaw} disabled={status === "loading"}>
          {showRaw ? "Hide raw JSON" : "Show raw JSON"}
        </button>
        {status === "loading" && <p>Loading appointments…</p>}
        {status === "error" && <p>Couldn’t load appointments from Zanda.</p>}
        {status === "ready" && (appointments.length === 0 ? (
          <p>No upcoming appointments in the next 7 days.</p>
        ) : (
          <ul>
            {appointments.map(({ id, date, startAt, endAt, clients, attendanceState, flag, raw }, index) => {
              const label = [
                formatDate(date), `${startAt}–${endAt}`, clients.map(clientLabel).join(", "), attendanceState, flag,
              ].filter(Boolean).join(" · ");
              return (
                <li key={id ?? `missing-${index}`}>
                  {id ? <Link className="appointment-link" to={`${privateRoutePaths.analyticsAppointment}?id=${id}`}>{label}</Link> : label}
                  {showRaw && raw && (
                    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {JSON.stringify(raw, null, 2)}
                    </pre>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
      </section>
    </AnalyticsShell>
  );
}
