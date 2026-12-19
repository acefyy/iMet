import { AppLink } from "@/components/ui/actions";

export default function PrivacyPage() {
  return <article className="prose-page">
    <h1 className="page-heading">Your <span className="ink-swipe">data</span> in iMet</h1>
    <p>The demo contains authored fictional people and reserved fictional phone numbers. Demo records and appearance choices stay in this browser and do not sync to an account. Ordinary demo search runs locally and no notes leave your browser unless you choose an AI or voice action.</p>
    <h2>Private account records</h2>
    <p>When account features are configured, your email address, password hash when you use a password, saved people, memories, favorites, preferences, and session data are stored by the iMet service. Signing in with Google shares your Google account email with iMet. Verification and password reset emails are delivered by Resend. Account pages and APIs require a signed-in session and are not cached for offline use.</p>
    <h2>Optional AI and voice tools</h2>
    <p>When you choose Say it, your recording is sent to ElevenLabs for transcription, and the transcript is sent to Groq to prepare an editable draft. When you choose Type it and review your note, the typed note is sent to Groq to prepare the same kind of draft. Choosing Find from memory sends only your search description to Groq to translate it into search terms. Nothing is saved until you review and save it, and search terms are matched against records already saved. The public demo can use the same services through a short-lived anonymous session with a small daily allowance. These tools can be unavailable or limited by usage caps. Manual entry and ordinary search do not need them.</p>
    <h2>Private portraits</h2>
    <p>Your profile photo and portraits you upload for people in your collection are validated and reprocessed by the iMet server, then stored in the configured private image bucket. The image route checks your signed-in account before returning a portrait. Images are not placed in public offline caches. Removing a portrait or deleting an account queues its stored file for cleanup.</p>
    <h2>Resetting and offline use</h2>
    <p>Reset demo restores the original fictional records. You can also remove local demo data through your browser&apos;s site settings. The offline fallback caches only public app assets and a connection message. It does not queue changes for later upload.</p>
    <h2>When you open the site</h2>
    <p>Your browser requests pages and assets from the host. The host and configured service providers may keep operational logs under their own policies. iMet uses Vercel Web Analytics to count page views, signups, logins and email verification results. A temporary cookie holds the sign-in method or outcome for up to one minute. It contains no name, email or account ID. We remove query strings and private person IDs from analytics URLs. Fonts are served by the app itself.</p>
    <AppLink href="/demo/people">Back to demo</AppLink>
  </article>;
}
