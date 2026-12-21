import { LoaderCircle } from "lucide-react";
import { getPerthDateKey } from "../../../shared/dates";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import { readCurrentContinuity } from "../../../shared/zanda/currentContinuity";
import { DashboardShell } from "../../DashboardShell";
import { formatDate, formatTime } from "../../format";
import useNow from "../../useNow";
import { useContinuityResource } from "../ContinuityDiagnostics";
import { CaseloadView } from "./Caseload";
import "../report/practice.css";
import "../report/continuity.css";

/** The follow-up priority and the checks used to confirm status changes are tied to the Perth day. */
export default function ClientsPage() {
  const today = getPerthDateKey(new Date(useNow()));
  return <ClientsForDay key={today} />;
}

function ClientsForDay() {
  const { data, status, explanation, retry, reload, diagnostics } =
    useContinuityResource(true, appointmentsApiUrls.currentContinuity, readCurrentContinuity);

  return <DashboardShell title="Clients" status={status} onRefresh={retry}>
    <div className="practice-report continuity">
      <header className="practice-heading">
        <h1>Clients</h1>
        {data && <small className="continuity-asof">{formatDate(data.today)} · As of {formatTime(data.asOf)} Perth</small>}
      </header>
      {status !== "ready" && diagnostics}
      {data ? <CaseloadView key={data.asOf} report={data} onCheckRemaining={reload} />
        : <section className="practice-panel practice-status">
          {status === "loading" ? <><LoaderCircle size={20} /> Checking recent sessions and the next six weeks…</>
            : <><span>Couldn’t load your clients. {explanation}</span><button type="button" onClick={retry}>Try again</button></>}
        </section>}
      {status === "ready" && diagnostics}
    </div>
  </DashboardShell>;
}
