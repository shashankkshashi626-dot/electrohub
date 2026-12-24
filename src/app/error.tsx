"use client";
import { unstable_isUnrecognizedActionError } from "next/navigation";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const reference = error.digest && ` Reference: ${error.digest}`;
  // The website was updated after this page was opened, so its forms no longer match. Only a fresh page helps.
  if (unstable_isUnrecognizedActionError(error)) return <main className="wrap page"><div className="empty"><h1>Please reload this page</h1><p>The website was updated while this page was open, so nothing was sent. Reload the page and fill in the form again.</p><div className="row"><button className="btn" onClick={() => window.location.reload()}>Reload the page</button></div></div></main>;
  return <main className="wrap page"><div className="empty"><h1>This page could not load</h1><p>Something went wrong on our side. Try again, and contact support if it keeps happening.{reference}</p><div className="row"><button className="btn" onClick={reset}>Try again</button><a className="btn plain" href="/contact">Contact support</a></div></div></main>;
}
