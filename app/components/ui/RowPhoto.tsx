"use client";

import { useState } from "react";

/** The photo at the start of a row, or initials when there is none. */
export function RowPhoto({
  photo,
  initials,
}: {
  photo?: string;
  initials?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return initials;
  return (
    <img
      src={photo}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
