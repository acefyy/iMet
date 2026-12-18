import { parsePhoneNumberFromString } from "libphonenumber-js/min";

export function normalizePhone(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (!text.startsWith("+")) throw new Error("Include the country code, for example +92. Leave this empty if you do not know the number.");
  const phone = parsePhoneNumberFromString(text);
  if (!phone?.isValid()) throw new Error("Enter a valid international phone number with its country code.");
  if (/^\+1\d{3}55501\d{2}$/.test(phone.number)) throw new Error("That number is reserved for fictional examples. Enter the real number, or leave it empty.");
  return phone.number;
}

export function displayPhone(value: string): string {
  return parsePhoneNumberFromString(value)?.formatInternational() ?? value;
}
