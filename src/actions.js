// "Do it" actions: calendar, sending replies, reporting scams.

// ---------- Calendar ----------
const ymd = (iso) => iso.replaceAll("-", "");
const nextDay = (iso) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};
const icsEscape = (s = "") => String(s).replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");

export function googleCalendarUrl({ task, due, title }) {
  const p = new URLSearchParams({ action: "TEMPLATE", text: task, dates: `${ymd(due)}/${ymd(nextDay(due))}`, details: `${title || ""}\n\nAdded by Clarity` });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export function outlookCalendarUrl({ task, due, title }) {
  const p = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: task, startdt: due, enddt: nextDay(due), allday: "true", body: `${title || ""} (added by Clarity)` });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p}`;
}

/** Download an .ics file (Apple Calendar, Outlook desktop, anything) with a reminder the day before. */
export function downloadIcs({ task, due, title }) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clarity//EN", "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@clarity`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(due)}`, `DTEND;VALUE=DATE:${ymd(nextDay(due))}`,
    `SUMMARY:${icsEscape(task)}`, `DESCRIPTION:${icsEscape((title || "") + "\nAdded by Clarity")}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(task)}`, "TRIGGER:-PT15H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([ics], { type: "text/calendar" })),
    download: `${task.replace(/[^\w ]+/g, "").trim().slice(0, 40) || "deadline"}.ics`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- Sending ----------
export const sendTargets = (text) => [
  { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(text)}` },
  { id: "sms", label: "Text", href: `sms:?&body=${encodeURIComponent(text)}` },
  { id: "email", label: "Email", href: `mailto:?body=${encodeURIComponent(text)}` },
];

export async function shareText(text, title = "From Clarity") {
  if (!navigator.share) return false;
  try { await navigator.share({ title, text }); return true; } catch { return false; }
}

// ---------- Reporting scams (by region) ----------
export function region() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const byTz = { "Europe/London": "GB", "Africa/Accra": "GH", "Africa/Lagos": "NG", "Europe/Dublin": "IE", "Asia/Kolkata": "IN", "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Africa/Johannesburg": "ZA", "Africa/Nairobi": "KE" };
  if (byTz[tz]) return byTz[tz];
  if (tz.startsWith("America/") && /Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Montreal/.test(tz)) return "CA";
  if (tz.startsWith("America/")) return "US";
  return (navigator.language.split("-")[1] || "").toUpperCase();
}

const REPORT = {
  US: { name: "United States", steps: ["Forward scam texts to 7726 (SPAM). It's free and goes to your carrier.", "Report it to the FTC at ReportFraud.ftc.gov."], link: "https://reportfraud.ftc.gov/" },
  GB: { name: "United Kingdom", steps: ["Forward scam texts to 7726. It's free.", "Forward scam emails to report@phishing.gov.uk.", "If you lost money, contact your bank and report it to Action Fraud."], link: "https://www.actionfraud.police.uk/" },
  CA: { name: "Canada", steps: ["Forward scam texts to 7726 (SPAM).", "Report it to the Canadian Anti-Fraud Centre."], link: "https://antifraudcentre-centreantifraude.ca/" },
  AU: { name: "Australia", steps: ["Report it to Scamwatch.", "If you shared bank details, call your bank immediately."], link: "https://www.scamwatch.gov.au/report-a-scam" },
  // Verified on csa.gov.gh/report, 2026-11-26: "Call: 292", "SMS: 292", WhatsApp 0501603111.
  GH: { name: "Ghana", steps: ["Call or text 292, or WhatsApp 0501603111, to report it to the Cyber Security Authority (CERT-GH).", "If you sent mobile money, call your network's fraud line right away."], link: "https://www.csa.gov.gh/report" },
  // Verified on ke-cirt.go.ke/report-an-incident, 2026-11-26: incident form with Fraud and Spam categories.
  KE: { name: "Kenya", steps: ["Report it to the National KE-CIRT/CC using its incident form (choose Fraud or Spam). You can report anonymously.", "If you sent money by M-Pesa or bank, contact your provider immediately."], link: "https://ke-cirt.go.ke/report-an-incident/" },
  IE: { name: "Ireland", steps: ["Report it to your mobile network and to An Garda Síochána.", "If you shared bank details, call your bank immediately."], link: "https://www.garda.ie/" },
};
export function reportInfo() {
  const r = region();
  return REPORT[r] || { name: null, steps: ["Don't reply, click links or call numbers in the message.", "Report it to your mobile network or email provider as spam.", "If you shared bank details or sent money, call your bank immediately."], link: null };
}

export const warnFamilyText = (kind, reason) =>
  `Heads up: I got a ${kind || "message"} that Clarity flagged as a likely scam. ${reason || ""} If you get the same thing, don't click any links or pay anything.`.trim();
