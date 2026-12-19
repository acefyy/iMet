"use client";
import { AppButton, AppLink } from "@/components/ui/actions";
export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <section className="placeholder-page"><h1 className="page-heading">This page could not <span className="ink-swipe">open.</span></h1><p role="alert" className="muted">Try again. If you are offline, reconnect first. Your saved demo has not been replaced.</p><div className="action-row"><AppButton onClick={reset}>Try again</AppButton><AppLink href="/">Home</AppLink></div></section>; }
