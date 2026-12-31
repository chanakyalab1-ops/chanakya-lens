"use client";
import Image from "next/image";
import { useState } from "react";

// Publisher photos are hot-linked, and some sites refuse that. A photo that fails
// to load is dropped instead of leaving a broken-image icon.
export default function SafeImage(props: React.ComponentProps<typeof Image>) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  // eslint-disable-next-line jsx-a11y/alt-text
  return <Image {...props} onError={() => setFailed(true)} />;
}
