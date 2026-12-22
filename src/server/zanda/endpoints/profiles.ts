import { australianRegionLabels } from "../../../shared/australianRegions.ts";
import { matchesStatusName, type FollowUpStatus } from "../../../shared/zanda/currentContinuity.ts";
import { isRecord, parseZandaId } from "../../../shared/zanda/validation.ts";
import { zandaFailure } from "../errors.ts";
import { listPages } from "../pagination.ts";
import type { ReadContext, ZandaTransport } from "../transport.ts";
import { dateOf, linkedId, nameOf, optionalNumberOrText, optionalString, text } from "../values.ts";

type RawName = { name?: string | null };
type RawProfile = {
  id?: number | string;
  clientNumber?: number | string | null;
  salutation?: string | null;
  firstName?: string | null;
  middleName?: string | null;
  preferredName?: string | null;
  lastName?: string | null;
  timeZone?: string | null;
  customCategory?: RawName | null;
  customStatus?: RawName | null;
  pronouns?: RawName | null;
  alertNote?: string | null;
  dateOfBirth?: string | null;
  dateAdded?: string | null;
  emailAddress?: string | null;
  mobileTelephone?: string | null;
  homeTelephone?: string | null;
  workTelephone?: string | null;
  streetAddress?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  genderIdentity?: string | null;
  identity?: string | null;
  occupation?: string | null;
  marketingSource?: RawName | null;
  clientClassifications?: RawName[] | null;
  clientInsurers?: { insurerName?: string | null; policyName?: string | null }[] | null;
  customProfileFields?: { name?: string | null; value?: unknown }[] | null;
  isArchived?: boolean | null;
};

function hasName(row: RawProfile) {
  return [row.firstName, row.preferredName, row.lastName].some(text);
}

function isName(value: unknown) {
  return isRecord(value) && optionalString(value.name);
}

function optionalList(value: unknown, valid: (entry: unknown) => boolean) {
  return value == null || (Array.isArray(value) && value.every(valid));
}

function isProfile(row: Record<string, unknown>): row is RawProfile {
  return (linkedId(row) !== null || hasName(row))
    && optionalNumberOrText(row.clientNumber)
    && [row.salutation, row.firstName, row.middleName, row.preferredName, row.lastName, row.timeZone,
      row.alertNote, row.dateOfBirth, row.dateAdded, row.emailAddress, row.mobileTelephone, row.homeTelephone,
      row.workTelephone, row.streetAddress, row.city, row.state, row.postalCode, row.country, row.genderIdentity,
      row.identity, row.occupation].every(optionalString)
    && [row.customCategory, row.customStatus, row.pronouns, row.marketingSource].every(v => v == null || isName(v))
    && (row.isArchived == null || typeof row.isArchived === "boolean")
    && optionalList(row.clientClassifications, isName)
    && optionalList(row.clientInsurers, v => isRecord(v) && optionalString(v.insurerName) && optionalString(v.policyName))
    && optionalList(row.customProfileFields, isName);
}

const stateCodes = new Map(Object.entries(australianRegionLabels).map(([code, name]) => [name.toUpperCase(), code]));

function formatAddress(row: RawProfile) {
  const street = text(row.streetAddress);
  const city = text(row.city);
  const state = text(row.state);
  const postcode = text(row.postalCode);
  const country = text(row.country);
  if (country && !/^(AU|AUS|Australia)$/i.test(country)) {
    const place = [city, state, postcode].filter(Boolean).join(" ");
    return [street, place, country].filter(Boolean).join(", ");
  }

  const region = state?.toUpperCase().replace(/^AU-/, "").replace(/[.,]/g, "");
  const code = region && (stateCodes.get(region) ?? region);
  const locality = [city?.toUpperCase().replace(/,$/, ""), code, postcode].filter(Boolean).join(" ");
  return [street?.replace(/,$/, ""), locality].filter(Boolean).join("\n") || null;
}

function normalise(row: RawProfile) {
  const first = text(row.firstName);
  const preferred = text(row.preferredName);
  const last = text(row.lastName);
  const phones = [
    { label: "Mobile", number: text(row.mobileTelephone) },
    { label: "Home", number: text(row.homeTelephone) },
    { label: "Work", number: text(row.workTelephone) },
  ];

  return {
    id: linkedId(row),
    clientNumber: parseZandaId(row.clientNumber),
    name: [preferred ?? first, last].filter(Boolean).join(" ") || null,
    fullName: [text(row.salutation), first, text(row.middleName), last].filter(Boolean).join(" ") || null,
    preferredName: preferred !== first ? preferred : null,
    timeZone: text(row.timeZone),
    clientType: nameOf(row.customCategory),
    status: nameOf(row.customStatus),
    pronouns: nameOf(row.pronouns),
    alert: text(row.alertNote),
    birthDate: dateOf(row.dateOfBirth),
    since: dateOf(row.dateAdded),
    email: text(row.emailAddress),
    phone: phones[0].number ?? phones[1].number,
    phones: phones.flatMap(({ label, number }) => number ? [{ label, number }] : []),
    genderIdentity: text(row.genderIdentity),
    identity: text(row.identity),
    occupation: text(row.occupation),
    address: formatAddress(row),
    classifications: (row.clientClassifications ?? []).flatMap(item => nameOf(item) ?? []),
    insurers: (row.clientInsurers ?? []).flatMap(item => {
      const insurer = text(item.insurerName);
      const policy = text(item.policyName);
      return insurer ? [policy ? `${insurer} · ${policy}` : insurer] : [];
    }),
    source: nameOf(row.marketingSource),
    fields: (row.customProfileFields ?? []).flatMap(field => {
      const name = text(field.name);
      const value = text(field.value);
      return name && value ? [{ name, value }] : [];
    }),
    archived: row.isArchived === true,
  };
}

export type Profile = ReturnType<typeof normalise>;

type RawStatus = { id: number | string; isActive: boolean; name: string };

function isStatus(row: Record<string, unknown>): row is RawStatus {
  return linkedId(row) !== null && typeof row.isActive === "boolean" && !!text(row.name);
}

/** Zanda's reply must show this client holding exactly the requested status. */
function confirmsStatus(body: unknown, clientId: number, statusId: number, status: FollowUpStatus) {
  const profile = isRecord(body) ? body.data : null;
  return isRecord(profile) && linkedId(profile) === clientId && linkedId(profile.customStatus) === statusId
    && matchesStatusName(nameOf(profile.customStatus), status);
}

export function createProfiles(transport: ZandaTransport) {
  const profiles = transport.record({
    path: "client-profiles", accepts: isProfile, normalise,
    cache: { ttlSeconds: 120, maxEntries: 100 }, reusable: hasName,
  });
  const statuses = transport.collection({
    path: "custom-statuses", accepts: isStatus,
    normalise: row => ({ id: linkedId(row), active: row.isActive, name: text(row.name) }),
  });

  /** Resolve the status by name, then send the practice's single permitted write. */
  async function setStatus(context: ReadContext, clientId: number, status: FollowUpStatus) {
    const list = await listPages(cursor => statuses(context, { isActive: "true" }, cursor));
    if (list.type === "failed") return list;
    const matches = list.records.filter(row => row.active && matchesStatusName(row.name, status));
    const statusId = matches.length === 1 ? matches[0].id : null;
    if (!statusId) return { type: "status_unavailable" as const };

    const result = await transport.updateClientStatus(context, clientId, statusId);
    // A lost response can still mean a successful write. Never reuse the old profile.
    profiles.invalidate(clientId);
    if (result.type === "failed") return result;
    if (!confirmsStatus(result.body, clientId, statusId, status)) return zandaFailure("invalid_response");
    return { type: "loaded" as const, status };
  }

  return (context: ReadContext) => ({
    get: (clientId: number) => profiles.get(context, clientId),
    /** A live read that also drops any cached copy, so later reads see the same profile. */
    getFresh: (clientId: number) => {
      profiles.invalidate(clientId);
      return profiles.get(context, clientId, true);
    },
    getMany: (ids: readonly (number | null)[], deadline?: number, maxRequests?: number) =>
      profiles.getMany(context, ids, deadline, maxRequests),
    setStatus: (clientId: number, status: FollowUpStatus) => setStatus(context, clientId, status),
  });
}
