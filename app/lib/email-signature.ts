export const AUTOMATED_EMAIL_SIGNATURE = [
  "Averidi",
  "Data analysis for better business decisions",
  "averidi.com",
  "support@averidi.com",
  "+1 214-795-3393",
].join("\n");

const LEGACY_SIGNATURES = [
  "\n\nAveridi\nBusiness Data & Analytics",
  "\n\nAveridi",
];

function removeLegacySignature(text: string) {
  let body = text.trimEnd();
  for (const legacy of LEGACY_SIGNATURES) {
    if (body.endsWith(legacy)) {
      body = body.slice(0, -legacy.length).trimEnd();
      break;
    }
  }
  return body;
}

function normalizeRecipientName(name: string | null | undefined) {
  return String(name ?? "").trim().replace(/\s+/g, " ");
}

export function prependCustomerGreeting(text: string, recipientName?: string | null) {
  const name = normalizeRecipientName(recipientName);
  const body = text.trimStart();
  if (!name) return body;

  const greeting = `Hi ${name},`;
  const existingGreeting = /^(?:hi|hello|dear)\b[^\r\n]*(?:\r?\n(?:\r?\n)?|$)/i;
  if (existingGreeting.test(body)) {
    return body.replace(existingGreeting, `${greeting}\n\n`);
  }
  return body ? `${greeting}\n\n${body}` : greeting;
}

export function appendAutomatedEmailSignature(text: string) {
  const body = removeLegacySignature(text);
  return body ? `${body}\n\n${AUTOMATED_EMAIL_SIGNATURE}` : AUTOMATED_EMAIL_SIGNATURE;
}

export function formatAutomatedEmail(text: string, recipientName?: string | null) {
  return appendAutomatedEmailSignature(prependCustomerGreeting(text, recipientName));
}
