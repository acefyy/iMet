import { AppLink } from "@/components/ui/actions";

export default function PrivacyPage() {
  return <article className="prose-page">
    <h1 className="page-heading">Your data in iMet</h1>
    <p>The demo contains authored fictional people and reserved fictional phone numbers. Demo records and appearance choices stay in this browser and do not sync to an account. Demo search runs locally. Notes typed in the demo are not sent to an AI or speech service.</p>
    <h2>Private account records</h2>
    <p>When account features are configured, your username, password hash, saved people, memories, favorites, preferences, and session data are stored by the iMet service. Account pages and APIs require a signed-in session and are not cached for offline use.</p>
    <h2>Optional AI and voice tools</h2>
    <p>In an account, selecting the Groq checkbox and choosing Review details sends your note to Groq to prepare an editable draft. The draft is not saved until you review and save it. Choosing to transcribe a recording sends that recording to the configured ElevenLabs service. These tools can be unavailable or limited by usage caps. Manual entry and saved-record search do not need them.</p>
    <h2>Private portraits</h2>
    <p>Portraits you upload to an account are validated and reprocessed by the iMet server, then stored in the configured private image bucket. The image route checks your signed-in account before returning a portrait. Images are not placed in public offline caches. Removing a portrait or deleting an account queues its stored file for cleanup.</p>
    <h2>Resetting and offline use</h2>
    <p>Reset demo restores the original fictional records. You can also remove local demo data through your browser&apos;s site settings. The offline fallback caches only public app assets and a connection message. It does not queue changes for later upload.</p>
    <h2>When you open the site</h2>
    <p>Your browser requests pages and assets from the host. The host and configured service providers may keep operational logs under their own policies. iMet does not include product analytics or third-party fonts in this preview.</p>
    <AppLink href="/demo/people">Back to demo</AppLink>
  </article>;
}
