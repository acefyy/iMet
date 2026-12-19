"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RiArrowLeftLine, RiCheckLine, RiMicLine, RiPencilLine, RiText } from "@remixicon/react";
import { MeetingDate } from "@/components/ui/meeting-date";
import { Input } from "@/components/base/input/input";
import { AppButton, AppLink } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { request } from "@/lib/client/request";
import { ensureDemoSession } from "@/lib/client/demo-session";
import { personInputSchema, type PersonInput } from "@/lib/domain/validation";
import { badgeColors, type BadgeColor, type DemoPerson } from "@/lib/demo/person";
import { StaticBadge } from "@/components/people/static-badge";
import { VoiceCapture } from "@/components/people/voice-capture";

const empty = { name: "", role: "", organization: "", city: "", phone: "", color: "butter" as BadgeColor, tags: "", memory: "", place: "", metOn: "", introducedBy: "", introducedById: null };
type FormValues = Omit<PersonInput, "tags" | "phone" | "metOn"> & { tags: string; phone: string; metOn: string };
type Mode = "voice" | "type" | "details";
type ExtractionDraft = { name: string; role: string; organization: string; city: string; phone: string; memory: string; place: string; metOn: string; introducedBy: string; tags: string[] };
const colorNames: Record<BadgeColor, string> = { butter: "Butter", pistachio: "Pistachio", peach: "Peach", lavender: "Lavender" };

export function PersonEditor({ basePath, personId }: { basePath: "/demo/people" | "/people"; personId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const isDemo = pathname.startsWith("/demo/people");
  const demo = useDemo();
  const existing = isDemo ? demo.people.find((person) => person.id === personId) : undefined;
  const [accountPortrait, setAccountPortrait] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [mode, setMode] = useState<Mode>(personId ? "details" : "voice");
  const [reviewed, setReviewed] = useState(false);
  const [form, setForm] = useState<FormValues>(empty);
  const [sourceText, setSourceText] = useState("");
  const [loading, setLoading] = useState(Boolean(personId && !isDemo));
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [demoCapabilities, setDemoCapabilities] = useState<{ extraction: boolean; transcription: boolean } | null>(null);
  const initial = useRef(JSON.stringify(empty));
  const idempotencyKey = useRef<string | null>(null);
  const formJson = JSON.stringify(form);
  const dirty = useMemo(() => formJson !== initial.current || sourceText.length > 0 || transcript.length > 0, [formJson, sourceText, transcript]);
  useUnsavedChanges(dirty && !saved);

  useEffect(() => {
    if (!isDemo) return;
    let active = true;
    void request<{ extraction: boolean; transcription: boolean }>("/api/capabilities")
      .then((result) => { if (active) setDemoCapabilities(result); })
      .catch(() => { if (active) setDemoCapabilities({ extraction: false, transcription: false }); });
    return () => { active = false; };
  }, [isDemo]);

  useEffect(() => {
    if (existing) {
      const memory = existing.memories[0];
      const next: FormValues = { name: existing.name, role: existing.role, organization: existing.organization, city: existing.city, phone: existing.phone ?? "", color: existing.color, tags: existing.tags.join(", "), memory: memory?.note ?? "", place: memory?.place ?? "", metOn: memory?.metOn ?? "", introducedBy: memory?.introducedBy ?? "", introducedById: memory?.introducedById ?? null };
      setForm(next); initial.current = JSON.stringify(next); return;
    }
    if (!personId || isDemo) return;
    let active = true;
    void request<{ person: DemoPerson }>(`/api/people/${encodeURIComponent(personId)}`).then(({ person }) => {
      if (!active) return;
      setAccountPortrait(person.imageKey);
      const memory = person.memories[0];
      const next: FormValues = { name: person.name, role: person.role, organization: person.organization, city: person.city, phone: person.phone ?? "", color: person.color, tags: person.tags.join(", "), memory: memory?.note ?? "", place: memory?.place ?? "", metOn: memory?.metOn ?? "", introducedBy: memory?.introducedBy ?? "", introducedById: memory?.introducedById ?? null };
      setForm(next); initial.current = JSON.stringify(next);
    }).catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : "This person could not be opened."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [existing, personId, isDemo]);

  const previewSavedAt = existing?.savedAt ?? new Date().toISOString();
  const previewPerson: DemoPerson = {
    id: existing?.id ?? "preview",
    name: form.name.trim() || "A name to remember",
    role: form.role,
    organization: form.organization,
    city: form.city,
    phone: form.phone.trim() || null,
    color: form.color,
    favorite: existing?.favorite ?? false,
    tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    savedAt: previewSavedAt,
    updatedAt: existing?.updatedAt ?? previewSavedAt,
    imageKey: isDemo ? null : accountPortrait,
    memories: existing?.memories ?? [],
    memory: form.memory,
    place: form.place,
    metOn: form.metOn || null,
    introducedBy: form.introducedBy,
  };
  const update = (field: Exclude<keyof FormValues, "introducedById">, value: string) => { setForm((current) => ({ ...current, [field]: value })); setError(""); };
  const aiAvailable = isDemo ? demoCapabilities?.extraction === true : true;

  function selectMode(next: Mode) {
    setMode(next);
    setError("");
  }

  async function prepareFromNote(value: string) {
    const note = value.trim();
    if (!note) { setError("Add a detail you remember, or choose Add details to start with their name."); return; }
    setSourceText(note);
    if (!aiAvailable) {
      setForm((current) => ({ ...current, memory: note }));
      setReviewed(true);
      setMode("details");
      return;
    }
    setExtracting(true); setError("");
    try {
      if (isDemo && !(await ensureDemoSession())) {
        throw new Error("AI suggestions are not available right now.");
      }
      const response = await request<{ draft: ExtractionDraft }>("/api/ai/extract", { method: "POST", body: JSON.stringify({ sourceText: note }) });
      const draft = response.draft;
      setForm((current) => ({ ...current, name: draft.name, role: draft.role, organization: draft.organization, city: draft.city, phone: draft.phone, memory: draft.memory || note, place: draft.place, metOn: draft.metOn, introducedBy: draft.introducedBy, tags: draft.tags.join(", ") }));
      setReviewed(true);
      setMode("details");
    } catch (failure) {
      setForm((current) => ({ ...current, memory: note }));
      setReviewed(true);
      setMode("details");
      setError(failure instanceof Error ? `${failure.message} Review the note manually before saving.` : "Details could not be extracted. Your note is still here. Review it manually before saving.");
    } finally { setExtracting(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || saved) return;
    const result = personInputSchema.safeParse({ ...form, tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean), introducedById: form.introducedById || null });
    if (!result.success) { setError(result.error.issues[0]?.message ?? "Check the details and try again."); return; }
    setBusy(true); setError("");
    try {
      let savedId: string;
      if (isDemo) {
        if (personId) {
          if (!demo.updatePerson(personId, result.data)) throw new Error("That edit could not be saved. Check the demo storage message and try again.");
          savedId = personId;
        } else {
          const id = demo.addPerson(result.data);
          if (!id) throw new Error("That person could not be saved. Check the demo storage message and try again.");
          savedId = id;
        }
      } else if (personId) {
        const response = await request<{ person: DemoPerson }>(`/api/people/${encodeURIComponent(personId)}`, { method: "PATCH", body: JSON.stringify(result.data) });
        savedId = response.person.id;
      } else {
        idempotencyKey.current ??= crypto.randomUUID();
        const response = await request<{ person: DemoPerson }>("/api/people", { method: "POST", headers: { "x-idempotency-key": idempotencyKey.current }, body: JSON.stringify(result.data) });
        savedId = response.person.id;
      }
      initial.current = JSON.stringify(form); setSaved(true);
      router.replace(`${basePath}/${encodeURIComponent(savedId)}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "We could not confirm the save. Your details are still here. Try again.");
    } finally { setBusy(false); }
  }

  if (loading || (isDemo && personId && demo.status === "loading")) return <p role="status" className="form-sheet">Opening this person…</p>;
  if (personId && isDemo && !existing) return <section className="empty-state"><h1 className="page-heading">This person is not in your collection.</h1><p>The demo may have been reset or this link may be old.</p><AppLink href={basePath}>Your people</AppLink></section>;

  return <div className="capture-layout">
    <section className="form-sheet" aria-labelledby="capture-title">
      <AppLink href={personId ? `${basePath}/${encodeURIComponent(personId)}` : basePath} variant="secondary" className="back-link" leadingIcon={RiArrowLeftLine}>Back to people</AppLink>
      <span className="paper-label">{personId ? "A detail to keep current" : "A new person to remember"}</span>
      <h1 id="capture-title" className="page-heading">{personId ? "Edit their details." : "Remember someone."}</h1>
      {!personId && <div className="capture-tabs" role="group" aria-label="How would you like to remember them?">
        <AppButton type="button" variant={mode === "voice" ? "primary" : "secondary"} disabled={busy || extracting} aria-pressed={mode === "voice"} leadingIcon={RiMicLine} onClick={() => selectMode("voice")}>Say it</AppButton>
        <AppButton type="button" variant={mode === "type" ? "primary" : "secondary"} disabled={busy || extracting} aria-pressed={mode === "type"} leadingIcon={RiText} onClick={() => selectMode("type")}>Type it</AppButton>
        <AppButton type="button" variant={mode === "details" ? "primary" : "secondary"} disabled={busy || extracting} aria-pressed={mode === "details"} leadingIcon={RiPencilLine} onClick={() => selectMode("details")}>Add details</AppButton>
      </div>}
      {mode === "voice" && !personId && <div className="voice-capture-sheet">
        {isDemo && demoCapabilities === null && <p className="form-hint" role="status">Checking whether voice capture is available…</p>}
        {isDemo && demoCapabilities !== null && !demoCapabilities.transcription && <div className="storage-error"><p>Voice capture is not available in this demo. Your browser will not start recording. Type the memory instead.</p><AppButton type="button" variant="secondary" onClick={() => selectMode("type")}>Type it instead</AppButton></div>}
        {(!isDemo || demoCapabilities?.transcription) && <>
          {isDemo && demoCapabilities?.transcription && <p className="form-hint">This demo uses a temporary session with a small daily transcription allowance. Your recording is sent only when you request a transcript.</p>}
          <VoiceCapture
            initialTranscript={transcript}
            preparing={extracting}
            onTranscriptChange={setTranscript}
            onTranscriptReady={(value) => { setTranscript(value); void prepareFromNote(value); }}
          />
        </>}
      </div>}
      {mode === "type" && !personId ? <div className="form-stack">
        <div><label className="form-label" htmlFor="source-note">What do you remember?</label><textarea id="source-note" className="form-textarea" dir="auto" maxLength={4000} value={sourceText} disabled={extracting} onChange={(event) => setSourceText(event.target.value)} placeholder="A place, an introduction, something you talked about…" /><p className="form-hint">{isDemo ? "This note stays on this device in the demo and is sent to Groq for a suggested draft when available." : "Groq prepares an editable draft from this note. Nothing is saved until you review and choose Save person."}</p></div>
        {isDemo && demoCapabilities === null && <p className="form-hint" role="status">Checking whether AI suggestions are available…</p>}
        {isDemo && demoCapabilities !== null && !demoCapabilities.extraction && <p className="form-hint">AI suggestions are not available right now. Your note will be added as your own words.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <AppButton type="button" disabled={extracting || (isDemo && demoCapabilities === null)} onClick={() => { void prepareFromNote(sourceText); }}>{extracting ? "Preparing draft…" : "Review details"}</AppButton>
      </div> : mode === "voice" ? null : <form onSubmit={submit} className="form-stack" aria-busy={busy || extracting}>
        {reviewed && <p className="form-hint">Your note is ready to review. Complete what you know, leave uncertain details empty, and save when it looks right.</p>}
        {reviewed && sourceText && <details className="source-note-disclosure"><summary>Your original note</summary><p dir="auto">{sourceText}</p></details>}
        <fieldset><legend>Identity</legend>
          <Input name="name" label="Name or something you recognize" isRequired autoComplete="off" maxLength={100} value={form.name} onChange={(value) => update("name", value)} autoFocus />
          <div className="form-two-columns"><Input label="What they do" maxLength={120} value={form.role} onChange={(value) => update("role", value)} /><Input label="Organization" maxLength={120} value={form.organization} onChange={(value) => update("organization", value)} /></div>
          <div className="form-two-columns"><Input label="City" maxLength={80} value={form.city} onChange={(value) => update("city", value)} /><Input label="Phone, including country code" type="tel" inputDir="ltr" autoComplete="tel" placeholder="+92…" maxLength={50} value={form.phone} onChange={(value) => update("phone", value)} /></div>
        </fieldset>
        <fieldset className="form-section"><legend>How you met</legend>
          <Input label="Where you met" maxLength={160} value={form.place} onChange={(value) => update("place", value)} />
          <div className="form-two-columns"><MeetingDate label="When you met" value={form.metOn} onChange={(value) => update("metOn", value)} /><Input label="Who introduced you" maxLength={160} value={form.introducedBy} onChange={(value) => update("introducedBy", value)} /></div>
          <div><label className="form-label" htmlFor="memory-note">A detail worth keeping</label><textarea id="memory-note" className="form-textarea" dir="auto" maxLength={4000} value={form.memory} onChange={(event) => update("memory", event.target.value)} placeholder="What did you talk about? What do you want to remember?" /><p className="form-hint">{form.memory.length}/4000</p></div>
        </fieldset>
        <fieldset className="form-section"><legend>More details</legend>
          <Input label="Tags, separated by commas" maxLength={320} value={form.tags} onChange={(value) => update("tags", value)} hint="Up to 8 tags, 32 characters each." />
          <div><span className="form-label" id="badge-color-label">Badge color</span><div className="color-choices" role="radiogroup" aria-labelledby="badge-color-label">{badgeColors.map((color) => <label key={color} className="color-choice"><input type="radio" name="badge-color" value={color} checked={form.color === color} onChange={() => setForm((current) => ({ ...current, color }))} /><span className="color-swatch" data-color={color} aria-hidden="true" /><span>{colorNames[color]}</span></label>)}</div></div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <AppButton type="submit" leadingIcon={RiCheckLine} disabled={busy || saved}>{busy || saved ? "Saving…" : personId ? "Save changes" : "Save person"}</AppButton>
      </form>}
    </section>
    <aside className="capture-preview" aria-label="Badge preview"><p className="paper-label">A person, in context</p><StaticBadge person={previewPerson} /></aside>
  </div>;
}
