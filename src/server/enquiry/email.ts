import {
  bookingTypes,
  contactPaths,
  enquiryTypes,
  type ContactPath,
} from "../../shared/enquiry/contract.ts";
import { escapeHtml } from "./html.ts";
import type { ValidatedEnquiry } from "./validation.ts";

type EmailTheme = {
  accent: string;
  background: string;
  cardBackground: string;
  cardBorder: string;
  headerBackground: string;
  labelText: string;
  messageBorder: string;
  panelBorder: string;
  subtleText: string;
};

type EnquiryEmailAddresses = {
  from: string;
  to: string;
};

type EmailPresentation = {
  heading: string;
  subjectPrefix: string;
  theme: EmailTheme;
};

const emailPresentations: Record<ContactPath, EmailPresentation> = {
  appointment: {
    heading: "Appointment Enquiry",
    subjectPrefix: "App Request",
    theme: {
      accent: "#8fb7c0",
      background: "#eef4f3",
      cardBackground: "#f8fbfb",
      cardBorder: "#c8dadd",
      headerBackground: "#1f4c58",
      labelText: "#d9edf0",
      messageBorder: "#bfd4d8",
      panelBorder: "#c8dadd",
      subtleText: "#5a7479",
    },
  },
  consult: {
    heading: "Consult Enquiry",
    subjectPrefix: "Consult Request",
    theme: {
      accent: "#d8a85f",
      background: "#f7efe2",
      cardBackground: "#fffaf1",
      cardBorder: "#e3c88f",
      headerBackground: "#7a4e1f",
      labelText: "#ffe6b7",
      messageBorder: "#e3c88f",
      panelBorder: "#e3c88f",
      subtleText: "#7b684b",
    },
  },
  question: {
    heading: "General Enquiry",
    subjectPrefix: "General Enq",
    theme: {
      accent: "#d8a85f",
      background: "#f4efe6",
      cardBackground: "#ffffff",
      cardBorder: "#d8e2d9",
      headerBackground: "#234b3d",
      labelText: "#d7e4da",
      messageBorder: "#cdd9cf",
      panelBorder: "#cdd9cf",
      subtleText: "#6f7d73",
    },
  },
};

function sanitizeHeaderName(name: string) {
  return name
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function getSubjectName(name: string) {
  const parts = name.split(" ").filter(Boolean);
  const firstName = parts[0] ?? "";
  const lastInitial = parts.length > 1 ? parts[parts.length - 1][0].toUpperCase() : "";

  return [firstName, lastInitial].filter(Boolean).join(" ");
}

function getSenderAddress(configuredSender: string) {
  const sender = configuredSender.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  const addressMatch = sender.match(/<([^<>]+)>$/);

  return (addressMatch?.[1] ?? sender).trim();
}

function getEmailDisplayName(name: string) {
  if (!name) return "Website visitor";
  const atomPattern = /^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~.]+$/;

  if (name.split(" ").every((part) => atomPattern.test(part))) {
    return name;
  }

  return `"${name.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

type DetailRow = [label: string, value: string];

function getBookingRows(enquiry: ValidatedEnquiry, mobileLabel: string): DetailRow[] {
  if (enquiry.contactPath === "question") return [];

  const rows: DetailRow[] = [];
  if (enquiry.contactPath === "consult") rows.push([mobileLabel, enquiry.mobile]);
  rows.push(["Availability", enquiry.availability], ["Timezone", enquiry.timeZoneLabel]);
  return rows;
}

function getEnquiryText(enquiry: ValidatedEnquiry) {
  const path = contactPaths[enquiry.contactPath];
  const rows: DetailRow[] = [["Enquiry type", enquiryTypes[path.enquiryType].label]];
  if (path.enquiryType === "booking") {
    rows.push(["Booking request", bookingTypes[path.bookingType].label]);
  }
  rows.push(["Name", enquiry.name], ["Email", enquiry.email], ...getBookingRows(enquiry, "Mobile number"));

  return [
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `Message:\n${enquiry.message}`,
  ].join("\n");
}

function renderMultilineText(value: string) {
  return escapeHtml(value).replace(/\r\n|\r|\n/g, "<br />");
}

function renderDetailPanel(rows: DetailRow[], theme: EmailTheme) {
  if (!rows.length) {
    return "";
  }

  const rowMarkup = rows
    .map(([label, value], index) => {
      const borderTop = index === 0 ? "0" : `1px solid ${theme.cardBorder}`;

      return `
        <tr>
          <td style="width: 116px; padding: 12px 16px 12px 18px; border-top: ${borderTop}; vertical-align: top;">
            <p style="margin: 0; color: ${theme.subtleText}; font-family: Arial, sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.12em; line-height: 1.4; text-transform: uppercase;">${escapeHtml(label)}</p>
          </td>
          <td style="padding: 12px 18px 12px 0; border-top: ${borderTop}; vertical-align: top;">
            <p style="margin: 0; color: #1f2c25; font-family: Arial, sans-serif; font-size: 15px; line-height: 1.45;">${renderMultilineText(value)}</p>
          </td>
        </tr>
      `;
    })
    .join("");

  return `
    <div style="margin: 0 0 18px; border: 1px solid ${theme.cardBorder}; border-left: 5px solid ${theme.accent}; border-radius: 18px; overflow: hidden; background: ${theme.cardBackground};">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse: collapse;">
        ${rowMarkup}
      </table>
    </div>
  `;
}

function getEnquiryHtml(enquiry: ValidatedEnquiry, { heading, theme }: EmailPresentation) {
  const safeEmailHeading = escapeHtml(heading);
  const safeName = escapeHtml(enquiry.name);
  const safeMessage = renderMultilineText(enquiry.message);
  const detailPanel = renderDetailPanel(getBookingRows(enquiry, "Mobile"), theme);

  return `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 0; background: ${theme.background}; color: #1f2c25; font-family: Georgia, 'Times New Roman', serif;">
    <div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">
      New enquiry from ${safeName} - ${safeEmailHeading}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background: ${theme.background}; border-collapse: collapse;">
      <tr>
        <td align="center" style="padding: 32px 14px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width: 100%; max-width: 680px; border-collapse: collapse;">
            <tr>
              <td style="border: 1px solid ${theme.panelBorder}; border-radius: 24px; overflow: hidden; background: #fffaf1;">
                <div style="padding: 28px 30px 25px; border-top: 7px solid ${theme.accent}; background: ${theme.headerBackground}; color: #fffaf1;">
                  <p style="margin: 0 0 12px; color: ${theme.labelText}; font-family: Arial, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase;">${safeEmailHeading}</p>
                  <h1 style="margin: 0; color: #fffaf1; font-size: 31px; line-height: 1.12; font-weight: 500;">${safeName}</h1>
                </div>

                <div style="padding: 24px 30px 28px;">
                  ${detailPanel}

                  <div style="margin: 0 0 20px; padding: 21px 24px; border: 1px solid ${theme.messageBorder}; border-radius: 20px; background: #ffffff;">
                    <p style="margin: 0 0 12px; color: ${theme.subtleText}; font-family: Arial, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase;">Message</p>
                    <div style="color: #1f2c25; font-family: Arial, sans-serif; font-size: 16px; line-height: 1.65;">${safeMessage}</div>
                  </div>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildEnquiryEmail(enquiry: ValidatedEnquiry, addresses: EnquiryEmailAddresses) {
  const presentation = emailPresentations[enquiry.contactPath];
  const name = sanitizeHeaderName(enquiry.name);

  return {
    from: `${getEmailDisplayName(name)} <${getSenderAddress(addresses.from)}>`,
    html: getEnquiryHtml(enquiry, presentation),
    reply_to: enquiry.email,
    subject: [presentation.subjectPrefix, getSubjectName(name)].filter(Boolean).join(" - "),
    text: getEnquiryText(enquiry),
    to: addresses.to,
  };
}
