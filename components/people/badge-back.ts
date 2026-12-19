import { displayDate, type PersonSummary } from "@/lib/domain/person";

/** Keep free-form notes on the memory sheet, not on the printed badge. */
export function badgeBack(person: PersonSummary) {
  const fields = [
    { label: "Where you met", value: person.place },
    { label: "When you met", value: person.metOn ? displayDate(person.metOn) : "" },
    { label: "Introduced by", value: person.introducedBy },
    { label: "Organization", value: person.organization },
    { label: "Tags", value: person.tags.join(" · ") },
  ].filter(({ value }) => value.trim());
  return fields.length ? fields : [{ label: "Meeting details", value: "No meeting details saved yet." }];
}
