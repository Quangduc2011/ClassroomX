"use client";

import DOMPurify from "isomorphic-dompurify";

type Props = {
  html: string | null | undefined;
  className?: string;
};

export function SafeHtml({ html, className }: Props) {
  if (!html?.trim()) return null;
  const clean = DOMPurify.sanitize(html, {
    ADD_ATTR: ["target", "rel"],
  });
  return (
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
