import { AppLink } from "@/components/ui/actions";

export function ComingSoon({ title, description }: { title: string; description: string }) {
  return <section className="placeholder-page"><h1 className="page-heading">{title}</h1><span className="paper-label">Coming soon</span><p className="muted">{description}</p><p className="meta muted">You can explore fictional people, search memories, and save favorites in the demo today.</p><div className="action-row"><AppLink href="/demo/people">Open demo</AppLink><AppLink href="/" variant="secondary">Back home</AppLink></div></section>;
}
