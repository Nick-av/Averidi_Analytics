import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page-shell">
      <section className="directory-hero">
        <div>
          <p className="eyebrow">404 · PAGE NOT FOUND</p>
          <h1>We could not find that page.</h1>
          <p className="directory-lead">
            The address may be incorrect, or the page may have moved.
          </p>
          <div className="cta-row">
            <Link className="button" href="/">Go to homepage</Link>
            <Link className="button secondary" href="/services">Explore services</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
