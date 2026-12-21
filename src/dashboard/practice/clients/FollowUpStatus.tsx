import { useEffect, useRef, useState } from "react";
import { appointmentsApiPath, readAppointmentsFailureReason } from "../../../shared/zanda/api";
import { followUpStatuses, type FollowUpStatus, type StatusChange } from "../../../shared/zanda/currentContinuity";
import { isRecord } from "../../../shared/zanda/validation";
import { formatDate } from "../../format";
import { requestTimeoutMs } from "../useZandaResource";

export type StatusTarget = Omit<StatusChange, "status"> & { name: string; date: string };

/** Resolves to null once the server confirms the change, otherwise to an explanation for the owner. */
async function saveStatus(change: StatusChange): Promise<string | null> {
  const uncertain = "Couldn’t confirm the change. Check the status in Zanda before trying again.";
  try {
    const response = await fetch(appointmentsApiPath, {
      method: "PATCH", mode: "same-origin", redirect: "error", referrerPolicy: "origin", cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(change), signal: AbortSignal.timeout(requestTimeoutMs),
    });
    // A refusal from the authentication middleware may not be JSON. The status code still explains it.
    const body: unknown = await response.json().catch(() => null);
    if (response.ok && isRecord(body) && body.status === change.status) return null;
    if (response.status === 409) return "This booking or client has changed. Refresh the list before deciding.";
    if (response.status === 422) return `Zanda needs exactly one active status called “${change.status}”. Check your custom statuses.`;
    const reason = readAppointmentsFailureReason(body);
    if (reason === "access") return "Zanda refused access. Check the API key’s permissions to update clients.";
    if (reason === "rate_limited") return "Zanda’s request limit was reached. Wait a minute and refresh the list.";
    return uncertain;
  } catch {
    return uncertain;
  }
}

type Props = {
  target: StatusTarget;
  onCancel: () => void;
  onSaved: (status: FollowUpStatus) => void;
};

export function FollowUpStatus({ target, onCancel, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState<FollowUpStatus>();
  const [error, setError] = useState<string>();
  const { appointmentId, statusCheck, name, date } = target;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function save(status: FollowUpStatus) {
    if (saving || error) return;
    setSaving(status);
    const failure = await saveStatus({ appointmentId, statusCheck, status });
    if (!failure) return onSaved(status);
    setSaving(undefined);
    setError(failure);
  }

  return <dialog ref={dialog} className="follow-up-status" aria-labelledby="status-title" aria-describedby="status-effect"
    onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}>
    <h2 id="status-title">Change {name}’s status in Zanda?</h2>
    <small>Last appointment · {formatDate(date, true)}</small>
    <p id="status-effect">
      Both choices remove {name} from follow-up on Clients and Overview. Session history and fees stay in your reports.
      You can change the status again in Zanda.
    </p>
    {error && <p className="practice-caution" role="alert">{error}</p>}
    {saving && <p role="status">Saving {saving} in Zanda…</p>}
    <div>
      <button type="button" disabled={!!saving} onClick={onCancel}>{error ? "Close" : "Cancel"}</button>
      {!error && followUpStatuses.map(status => <button key={status} type="button" disabled={!!saving}
        onClick={() => void save(status)}>Set {status}</button>)}
    </div>
  </dialog>;
}
