"use client";

import { useEffect, useState } from "react";

type Heading = {
  id: string;
  label: string;
  level?: 2 | 3;
};

export default function ArticleTableOfContents({
  headings,
}: {
  headings: Heading[];
}) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 900px)");
    const updateViewport = () => setIsMobile(mediaQuery.matches);

    updateViewport();
    mediaQuery.addEventListener("change", updateViewport);

    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  const contents = headings.length > 0 ? (
    <nav className="article-toc" aria-label="Article sections">
      {headings.map((heading) => (
        <a href={"#" + heading.id} className={heading.level === 3 ? "article-toc-subheading" : undefined} key={heading.id}>
          {heading.label}
        </a>
      ))}
    </nav>
  ) : (
    <p>This guide is structured around the main business question and practical next steps.</p>
  );

  if (isMobile && headings.length > 0) {
    return (
      <>
        <p className="eyebrow">IN THIS GUIDE</p>
        <details>
          <summary>Key sections ({headings.length})</summary>
          {contents}
        </details>
      </>
    );
  }

  return (
    <>
      <p className="eyebrow">IN THIS GUIDE</p>
      <h2>Key sections</h2>
      {contents}
    </>
  );
}
