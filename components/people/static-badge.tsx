import Image from "next/image";
import { initials, type DemoPerson } from "@/lib/demo/person";

export function StaticBadge({ person }: { person: DemoPerson }) {
  return <div className="static-stage" aria-hidden="true">
    <div className="lanyard-strap" /><div className="lanyard-clip" />
    <div className="static-badge" data-color={person.color}>
      <span className="badge-slot" />
      <span className="person-initials">{initials(person.name)}</span>
      <p className="person-name">{person.name}</p>
      {person.role && <p className="person-role">{person.role}</p>}
      <div className="static-badge-brand"><Image src="/brand/symbol-ink.svg" width={24} height={24} alt="" /><span>iMet · Demo</span></div>
    </div>
  </div>;
}
