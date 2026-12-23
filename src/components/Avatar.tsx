"use client";

import { useState } from "react";
import { PersonIcon } from "./Icons";

/** The Google profile photo, or a person icon without one: while offline, or when it doesn't load. */
export function Avatar({ image }: { image: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!image || failed)
    return (
      <span className="avatar avatar--icon" aria-hidden>
        <PersonIcon />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="avatar"
      src={image}
      alt=""
      width={32}
      height={32}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      // It may have failed before the page became interactive.
      ref={(el) => {
        if (el?.complete && !el.naturalWidth) setFailed(true);
      }}
    />
  );
}
