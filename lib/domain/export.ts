import type { PersonSummary } from "./person";
function escapeVcard(value: string) { return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;"); }
function foldLine(value: string) {
  const parts: string[] = [];
  let line = "";
  let bytes = 0;
  for (const char of value) {
    const size = new TextEncoder().encode(char).length;
    if (bytes + size > 74) { parts.push(line); line = ` ${char}`; bytes = size + 1; }
    else { line += char; bytes += size; }
  }
  parts.push(line);
  return parts.join("\r\n");
}
export function toVCard(person: PersonSummary) {
  return ["BEGIN:VCARD", "VERSION:3.0", `FN:${escapeVcard(person.name)}`, ...(person.phone ? [`TEL;TYPE=CELL:${escapeVcard(person.phone)}`] : []), ...(person.organization ? [`ORG:${escapeVcard(person.organization)}`] : []), ...(person.role ? [`TITLE:${escapeVcard(person.role)}`] : []), ...(person.city ? [`ADR;TYPE=HOME:;;${escapeVcard(person.city)};;;;`] : []), "END:VCARD", ""].map(foldLine).join("\r\n");
}
export function toCollectionJson(people: PersonSummary[]) {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), people: people.map(({ id, name, role, organization, city, phone, color, favorite, tags, savedAt, updatedAt, memories }) => ({ id, name, role, organization, city, phone, color, favorite, tags, savedAt, updatedAt, memories })) }, null, 2);
}
