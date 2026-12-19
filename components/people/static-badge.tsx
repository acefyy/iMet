import Image from "next/image";
import { displayPhone, type DemoPerson } from "@/lib/demo/person";
import { PersonPortrait } from "@/components/people/person-portrait";

export function StaticBadge({ person }: { person: DemoPerson }) {
  return <div className="static-stage" aria-hidden="true">
    <div className="lanyard-strap"><span>iMet</span></div><div className="lanyard-clip" />
    <div className="static-badge" data-color={person.color}>
      <span className="badge-slot" />
      <PersonPortrait name={person.name} imageUrl={person.imageKey} />
      <p className="person-name">{person.name}</p>
      {person.role && <p className="person-role">{person.role}</p>}
      {person.city && <p className="static-badge-city" dir="auto">{person.city}</p>}
      {person.phone && <p className="static-badge-phone" dir="ltr">{displayPhone(person.phone)}</p>}
      <div className="static-badge-brand"><Image src="/brand/symbol-ink.svg" width={24} height={24} alt="" /><span>iMet</span></div>
    </div>
  </div>;
}
