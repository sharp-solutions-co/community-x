import { parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * Parses and normalizes a phone number into strict E.164 format (e.g. "+14155552671").
 * Returns null if the input is not a valid phone number.
 */
export function normalizePhoneE164(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parsed = parsePhoneNumberFromString(trimmed);
  if (!parsed || !parsed.isValid()) {
    return null;
  }

  return parsed.number;
}

/**
 * Generates a deterministic placeholder email from an E.164 phone number
 * for Better Auth's required unique `email` field when registering by phone.
 */
export function phoneToPlaceholderEmail(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  return `${digits}@phone.local`;
}
