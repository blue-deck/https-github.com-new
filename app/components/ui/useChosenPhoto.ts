"use client";

import { useEffect, useState } from "react";

/** A link to a photo that was only just chosen on this device. */
export function useChosenPhoto(photo: File | null) {
  const [link, setLink] = useState("");

  useEffect(() => {
    if (!photo) {
      setLink("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setLink(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  return link;
}
