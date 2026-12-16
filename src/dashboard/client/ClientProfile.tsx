import { CalendarDays, Check, Copy, ExternalLink, Globe2, Mail, MapPin, Phone, UserRound } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { getPerthDateKey } from "../../shared/dates";
import { perthTimeZone } from "../../shared/zonedTime";
import { zandaNotesUrl } from "../practice/zandaLinks";
import type { AppointmentClientDetail, AppointmentDetail } from "../../shared/zanda/appointments";
import type { ClientFile, ClientProfile } from "../../shared/zanda/client";
import { formatDate, relativeDay } from "../format";
import { formatMinutes } from "../practice/appointmentFormat";
import { appointmentTiming, clientSessionTime, clientTimeZoneLabel, sessionStatus } from "../practice/sessionTime";
import { courseSummary } from "./clientCourse";
import useNow from "../useNow";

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
export function ClientHero({ booking, client, file }: {
  booking: AppointmentDetail; client: AppointmentClientDetail | null; file: ClientFile | undefined;
}) {
  const now = useNow();
  const today = getPerthDateKey(new Date(now));
  const status = sessionStatus(booking, now);
  const profile = file?.profile ?? null;
  const number = file?.sessions ? courseSummary(file.sessions, booking, now).number : null;
  const name = client?.name ?? (booking.clients.length ? "Name unavailable" : "No client linked");
  const facts = [
    client?.pronouns, client && client.age !== null && `Age ${client.age}`, profile?.genderIdentity,
    client?.clientType, client?.status,
  ].filter(Boolean);
  const elsewhere = client?.timeZone && client.timeZone !== perthTimeZone ? client.timeZone : null;
  const elapsed = status.current ? (now - status.start) / (status.finish - status.start) : 0;

  return (
    <header className="client-hero">
      <div className="client-who">
        <p className="client-eyebrow">
          {[profile?.clientNumber && `Client #${profile.clientNumber}`, client?.since && `Added ${formatDate(client.since, true)}`]
            .filter(Boolean).join(" · ") || "Client"}
        </p>
        <h1>{name}</h1>
        {facts.length > 0 && <p className="client-facts-line">{facts.join(" · ")}</p>}
        <div className="client-reach">
          {client?.phone && <ContactValue type="phone" value={client.phone} />}
          {client?.email && <ContactValue type="email" value={client.email} />}
          {client && !client.phone && !client.email && <span className="client-muted">No phone or email recorded</span>}
          {elsewhere && (
            <span className="client-contact" title={elsewhere}>
              <Globe2 size={15} /> Their time {clientSessionTime(booking, elsewhere)}
            </span>
          )}
        </div>
        <div className="client-chips">
          {profile?.archived && <span data-tone="warning">Archived in Zanda</span>}
          {profile?.clientNumber && (
            <a href={zandaNotesUrl({ clientNumber: profile.clientNumber, noteNumber: null })} target="_blank" rel="noopener noreferrer">
              Notes in Zanda <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
      <aside className="client-session" data-current={status.current}>
        <p className="client-session-eyebrow">
          <CalendarDays size={15} /> {number ? `Session ${number}` : "Booking"} · {relativeDay(booking.date, today, "full")}
        </p>
        <strong>{booking.startAt}–{booking.endAt}{status.overnight && <small> +1 day</small>}</strong>
        <p>{appointmentTiming(booking, now)} · {formatMinutes(status.minutes)} · Perth time</p>
        {status.current && <div className="client-progress"><i style={{ width: `${elapsed * 100}%` }} /></div>}
        <div className="client-session-tags">
          {status.label && <span className="client-status" data-state={status.label}>{status.label}</span>}
          {booking.location && <span><MapPin size={13} /> {booking.location}</span>}
          {booking.flag && <span>{booking.flag}</span>}
          {booking.recurring && <span>Recurring</span>}
          {!status.past && booking.reminder === false && <span>No reminder scheduled</span>}
        </div>
      </aside>
    </header>
  );
}

/** Profile details beyond the header, as recorded in Zanda. */
export function About({ booking, client, profile }: {
  booking: AppointmentDetail; client: AppointmentClientDetail | null; profile: ClientProfile | null;
}) {
  const rows: [string, ReactNode][] = [];
  const add = (label: string, value: ReactNode) => { if (value) rows.push([label, value]); };
  add("Name", profile?.fullName);
  add("Preferred name", profile?.preferredName);
  add("Born", profile?.birthDate && formatDate(profile.birthDate, true));
  add("Gender identity", profile?.genderIdentity);
  add("Identity", profile?.identity);
  add("Occupation", profile?.occupation);
  for (const { label, number } of profile?.phones ?? []) add(`${label} phone`, number);
  add("Email", client?.email);
  add("Address", profile?.address);
  if (client?.timeZone) add("Time zone", clientTimeZoneLabel(booking, client.timeZone));
  add("Found us via", profile?.source);
  add("Classification", profile?.classifications.join(", "));
  add("Insurance", profile?.insurers.join(", "));
  for (const { name, value } of profile?.fields ?? []) add(name, value);
  add("Added", client?.since && formatDate(client.since, true));

  return (
    <section className="client-panel">
      <h2><UserRound /> About</h2>
      {!profile && <p className="client-muted">More profile details unavailable.</p>}
      {rows.length > 0 && (
        <dl className="client-about">
          {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      )}
    </section>
  );
}
