import { parsePhoneNumberFromString } from "libphonenumber-js";

export function normalizePhoneE164(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parsed = parsePhoneNumberFromString(trimmed);
  if (!parsed || !parsed.isValid()) {
    return null;
  }

  return parsed.number;
}

export function phoneToPlaceholderEmail(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  return `${digits}@phone.local`;
}
