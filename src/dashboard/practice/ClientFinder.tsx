import { useEffect, useRef, useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { Link } from "react-router-dom";
import { appointmentsApiUrls } from "../../shared/zanda/api";
import { readCurrentContinuity } from "../../shared/zanda/currentContinuity";
import { relativeDay } from "../format";
import { clientPath } from "./appointmentFormat";
import { clientsPath, matchesName } from "./clients/rosterFilters";
import useZandaResource from "./useZandaResource";

/** Opening the finder is the only extra read. Filter the current roster locally, never send a name. */
export function ClientFinder({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const { data, status, explanation, retry } = useZandaResource(appointmentsApiUrls.currentContinuity, readCurrentContinuity);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector("input")?.focus();
    return () => element.close();
  }, []);

  const roster = data ? [...data.booked, ...data.review] : [];
  const matches = roster.filter(row => matchesName(row.name, query));
  const incomplete = data && (data.unchecked.length || data.unlinked || roster.some(row => !row.name));

  return <dialog ref={dialog} className="dashboard-finder" aria-label="Find client" onCancel={onClose}>
    <div>
      <Search size={20} />
      <input type="search" autoComplete="off" spellCheck={false} aria-label="Client name"
        placeholder="Find a client by name" value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter" && matches.length === 1) dialog.current?.querySelector<HTMLAnchorElement>("li a")?.click();
        }} />
      <button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button>
    </div>
    <p>Clients with a booking in the next six weeks or on the follow-up list.</p>
    {status === "loading" && <p>Loading clients…</p>}
    {status === "error" && <p>Couldn’t read the client list. {explanation} <button type="button" onClick={retry}>Retry</button></p>}
    {data && <>
      {matches.length ? <ul>
        {matches.map((row, index) => {
          const detail = "next" in row
            ? `Next · ${relativeDay(row.next, data.today)} at ${row.startAt}`
            : `Last booking · ${relativeDay(row.date, data.today)}`;
          return <li key={row.appointmentId ?? `missing-${index}`}>
            {row.appointmentId
              ? <Link to={clientPath(row.appointmentId)} state={{ from: "clients" }} onClick={onClose}>
                  <strong>{row.name}</strong><span>{detail}</span><ChevronRight size={15} />
                </Link>
              : <p>{row.name} · No booking link</p>}
          </li>;
        })}
      </ul> : <p>No matching names in this list.</p>}
      {!!incomplete && <p>Some names or appointments couldn’t be checked.</p>}
    </>}
    <Link to={clientsPath("all")} onClick={onClose}>Open Clients <ChevronRight size={14} /></Link>
  </dialog>;
}
