"use client";
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="wrap page"><div className="empty"><h1>This page could not load</h1><p>Something went wrong on our side. Try again, and contact support if it keeps happening.{error.digest && ` Reference: ${error.digest}`}</p><div className="row"><button className="btn" onClick={reset}>Try again</button><a className="btn plain" href="/contact">Contact support</a></div></div></main>;
}
