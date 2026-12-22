import { useState } from "react";
import { CalendarDays, LoaderCircle, UsersRound } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { getPerthDateKey } from "../../../shared/dates";
import { appointmentsApiUrls } from "../../../shared/zanda/api";
import { readCurrentContinuity } from "../../../shared/zanda/currentContinuity";
import { DashboardShell } from "../../DashboardShell";
import { formatDate, formatTime } from "../../format";
import useNow from "../../useNow";
import { useContinuityResource } from "../ContinuityDiagnostics";
import { ClientRoster } from "./ClientRoster";
import { clientFilter, type ClientFilter } from "./rosterFilters";
import "./caseload.css";

/** The follow-up priority and the checks used to confirm status changes are tied to the Perth day. */
export default function ClientsPage() {
  const today = getPerthDateKey(new Date(useNow()));
  return <ClientsForDay key={today} />;
}

function ClientsForDay() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const diary = params.get("view") === "diary";
  const filter = clientFilter(params.get("filter"));
  const { data, status, explanation, retry, reload, diagnostics } =
    useContinuityResource(true, appointmentsApiUrls.currentContinuity, readCurrentContinuity);

  function showList(next: ClientFilter, showDiary = false) {
    const nextParams = new URLSearchParams();
    if (showDiary) nextParams.set("view", "diary");
    if (next !== "all") nextParams.set("filter", next);
    setParams(nextParams, { replace: showDiary === diary });
  }

  return <DashboardShell title="Clients" status={status} onRefresh={retry}>
    <div className="practice-report">
      <header className="practice-heading">
        <div>
          <p className="dashboard-kicker">Caseload</p>
          <h1 className="dashboard-title">Clients</h1>
          {data && <small>{formatDate(data.today)} · As of {formatTime(data.asOf)} Perth</small>}
        </div>
        <div className="practice-ranges">
          <button type="button" aria-pressed={!diary} onClick={() => showList(filter)}>
            <UsersRound size={16} /> Client list
          </button>
          <button type="button" aria-pressed={diary} onClick={() => showList(filter, true)}>
            <CalendarDays size={16} /> Coverage & diary
          </button>
        </div>
      </header>
      {status !== "ready" && diagnostics}
      {data ? <ClientRoster key={data.asOf} report={data} diary={diary} filter={filter} onSelect={showList}
          query={query} onSearch={setQuery} onCheckRemaining={reload} />
        : <section className="practice-panel practice-status">
          {status === "loading" ? <><LoaderCircle size={20} /> Checking recent sessions and the next six weeks…</>
            : <><span>Couldn’t load your clients. {explanation}</span><button type="button" onClick={retry}>Try again</button></>}
        </section>}
      {status === "ready" && diagnostics}
    </div>
  </DashboardShell>;
}
