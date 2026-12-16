import { useState } from "react";
import { ArrowRight, Receipt } from "lucide-react";
import { Link } from "react-router-dom";
import { getPerthDateKey } from "../../contracts/analyticsContract";
import {
  appointmentsApiPath,
  readUpcomingAppointments,
  type AppointmentClientSummary,
  type UpcomingAppointment,
} from "../../contracts/appointmentContract";
import { privateRoutePaths } from "../../data/routes";
import useDocumentMetadata from "../../hooks/useDocumentMetadata";
import { formatDate } from "./analyticsFormatters";
import { AnalyticsShell } from "./AnalyticsShell";
import useZandaResource, { explainZandaFailure } from "./useZandaResource";

function clientLabel(client: AppointmentClientSummary | null) {
  const name = client?.name ?? "Name unavailable";
  const details = [client?.clientType, client?.timeZone].filter(Boolean).join(", ");
  return details ? `${name} (${details})` : name;
}

function appointmentLabel({ date, startAt, endAt, clients, attendanceState, flag }: UpcomingAppointment) {
  return [formatDate(date), `${startAt}–${endAt}`, clients.map(clientLabel).join(", "), attendanceState, flag]
    .filter(Boolean)
    .join(" · ");
}

export default function OverviewPage() {
  useDocumentMetadata("Overview | Vive Analytics", "Private overview for Vive Counselling.", "noindex, nofollow");
  const [showRaw, setShowRaw] = useState(false);
  const { data: appointments, failure, retry, replaceData, status } = useZandaResource(
    showRaw ? `${appointmentsApiPath}?raw=1` : appointmentsApiPath,
    readUpcomingAppointments,
  );

  function toggleRaw() {
    if (showRaw && appointments) {
      // The raw response already includes the summaries. Hiding it needs no new profile lookups.
      replaceData(appointmentsApiPath, appointments.map(({ raw, ...summary }) => summary));
    }
    setShowRaw(!showRaw);
  }

  return (
    <AnalyticsShell detailTitle="Overview" status={status} onRefresh={retry}>
      <div className="overview-heading">
        <div className="signal-report__intro">
          <p className="signal-kicker">{formatDate(getPerthDateKey())}</p>
          <h1>Overview</h1>
        </div>
        <Link className="overview-billing" to={privateRoutePaths.analyticsBilling}>
          <Receipt size={22} /> Billing status <ArrowRight size={19} />
        </Link>
      </div>
      <section>
        <h2>Appointments for the next 7 days (Perth time)</h2>
        <button type="button" onClick={toggleRaw} disabled={status === "loading"}>
          {showRaw ? "Hide raw JSON" : "Show raw JSON"}
        </button>
        {status === "loading" && <p>Loading appointments…</p>}
        {status === "error" && <p>Couldn’t load appointments from Zanda. {explainZandaFailure(failure)}</p>}
        {appointments && (appointments.length === 0 ? (
          <p>No upcoming appointments in the next 7 days.</p>
        ) : (
          <ul>
            {appointments.map((appointment, index) => {
              const { id, raw } = appointment;
              const label = appointmentLabel(appointment);
              return (
                <li key={id ?? `unlinked-${index}`}>
                  {id ? (
                    <Link className="appointment-link" to={`${privateRoutePaths.analyticsAppointment}?id=${id}`}>{label}</Link>
                  ) : label}
                  {showRaw && raw && <pre className="appointment-raw">{JSON.stringify(raw, null, 2)}</pre>}
                </li>
              );
            })}
          </ul>
        ))}
      </section>
    </AnalyticsShell>
  );
}
