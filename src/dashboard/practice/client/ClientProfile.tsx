import { CalendarDays, Check, ClipboardList, Copy, ExternalLink, Globe2, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { getPerthDateKey } from "../../../shared/dates";
import { zandaNotesUrl } from "../zandaLinks";
import type { AppointmentClientDetail, AppointmentDetail } from "../../../shared/zanda/appointments";
import type { ClientProfile } from "../../../shared/zanda/client";
import { formatDate, relativeDay } from "../../format";
import { formatMinutes } from "../appointmentFormat";
import { appointmentTiming, clientSessionTime, clientTimeZoneLabel, otherTimeZone, sessionStatus } from "../sessionTime";

function ContactValue({ value, type }: { value: string; type: "phone" | "email" }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), 2_500);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <span className="client-contact">
      {type === "phone" ? <Phone size={15} /> : <Mail size={15} />}
      <span>{value}</span>
      <button type="button" title={`Copy ${type}`} aria-label={`Copy ${type}`} onClick={copy}>
        {result === "copied" ? <Check size={14} /> : result === "failed" ? "Select to copy" : <Copy size={14} />}
      </button>
    </span>
  );
}

/** Who the client is and when this booking is. Renders from the booking before the client file loads. */
export function ClientHero({ booking, client, profile, sessionNumber, now }: {
  booking: AppointmentDetail; client: AppointmentClientDetail | null; profile: ClientProfile | null;
  sessionNumber: number | null; now: number;
}) {
  const today = getPerthDateKey(new Date(now));
  const status = sessionStatus(booking, now);
  const name = client?.name ?? (booking.clients.length ? "Name unavailable" : "No client linked");
  const facts = [
    client?.pronouns, client && client.age !== null && `Age ${client.age} at booking`,
    client?.clientType, client?.status,
  ].filter(Boolean);
  const elsewhere = otherTimeZone(client);

  return (
    <header className="client-hero">
      <div className="client-who">
        <p className="dashboard-kicker">
          {[profile?.clientNumber && `Client #${profile.clientNumber}`, client?.since && `Added ${formatDate(client.since, true)}`]
            .filter(Boolean).join(" · ") || "Client"}
        </p>
        <h1 className="dashboard-title">{name}</h1>
        {facts.length > 0 && <p className="client-facts-line">{facts.join(" · ")}</p>}
        <div className="client-reach">
          {client?.phone && <ContactValue type="phone" value={client.phone} />}
          {client?.email && <ContactValue type="email" value={client.email} />}
          {client && !client.phone && !client.email && <span className="client-muted">No phone or email recorded</span>}
          {profile?.clientNumber && (
            <a href={zandaNotesUrl({ clientNumber: profile.clientNumber, noteNumber: null })} target="_blank" rel="noopener noreferrer">
              Notes in Zanda <ExternalLink size={12} />
            </a>
          )}
        </div>
        {profile?.archived && <p data-tone="warning">Archived in Zanda</p>}
      </div>
      <aside className="client-session" data-current={status.current}>
        <p className="client-session-eyebrow">
          <CalendarDays size={15} /> {sessionNumber ? `Session ${sessionNumber}` : "Booking"} · {relativeDay(booking.date, today, "full")}
        </p>
        <strong>{booking.startAt}–{booking.endAt}{status.overnight && <small> +1 day</small>}</strong>
        <p>{appointmentTiming(booking, now)} · {formatMinutes(status.minutes)} · Perth time</p>
        {elsewhere && <p className="client-contact" title={elsewhere}>
          <Globe2 size={15} /> Their time {clientSessionTime(booking, elsewhere)}
        </p>}
        {status.current && <div className="client-progress"><i style={{ width: `${status.progress * 100}%` }} /></div>}
        <div className="client-session-tags">
          {status.label && <span className="client-status" data-state={status.label}>{status.label}</span>}
          {booking.location && <span><MapPin size={13} /> {booking.location}</span>}
          {booking.flag && <span>{booking.flag}</span>}
          {booking.recurring && <span>Recurring</span>}
          {!status.past && !status.closed && booking.reminder === false && <span>No reminder scheduled</span>}
        </div>
      </aside>
    </header>
  );
}

function Details({ rows }: { rows: [string, ReactNode][] }) {
  const recorded = rows.filter(([, value]) => value);
  if (!recorded.length) return <p className="client-muted">No details recorded.</p>;
  return (
    <dl className="client-about">
      {recorded.map(([label, value], i) => <div key={i}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

/** Profile details beyond the header, as recorded in Zanda. */
export function About({ booking, client, profile }: {
  booking: AppointmentDetail; client: AppointmentClientDetail | null; profile: ClientProfile | null;
}) {
  if (!profile) return <p className="client-message">More profile details unavailable.</p>;
  const personal: [string, ReactNode][] = [
    ["Name", profile.fullName],
    ["Preferred name", profile.preferredName],
    ["Born", profile.birthDate && formatDate(profile.birthDate, true)],
    ["Gender identity", profile.genderIdentity],
    ["Identity", profile.identity],
    ["Occupation", profile.occupation],
  ];
  for (const { label, number } of profile.phones) personal.push([`${label} phone`, <ContactValue value={number} type="phone" />]);
  if (client?.email) personal.push(["Email", <ContactValue value={client.email} type="email" />]);
  personal.push(["Address", profile.address]);
  if (client?.timeZone) personal.push(["Time zone", clientTimeZoneLabel(booking, client.timeZone)]);

  const practice: [string, ReactNode][] = [
    ["Added", client?.since && formatDate(client.since, true)],
    ["Client type", client?.clientType],
    ["Status", client?.status],
    ["Found us via", profile.source],
    ["Classification", profile.classifications.join(", ")],
    ["Insurance", profile.insurers.join(", ")],
  ];
  for (const { name, value } of profile.fields) practice.push([name, value]);

  return (
    <div className="client-profile">
      <section className="client-panel">
        <h2><UserRound /> Personal details</h2>
        <Details rows={personal} />
      </section>
      <section className="client-panel">
        <h2><ClipboardList /> Practice record</h2>
        <Details rows={practice} />
      </section>
    </div>
  );
}
