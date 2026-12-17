'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const KEY = 'cl_waitlist_strip_closed';

// A slim homepage strip pointing at the Lens+ waitlist. Rendered only while
// membership is not yet public; closing it is remembered on this device.
export default function WaitlistStrip() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      // First-time visitors see only the "New here?" strip; this one waits until it is dismissed.
      const introDone = window.localStorage.getItem('cl_intro_dismissed') === '1';
      if (introDone && !window.localStorage.getItem(KEY)) setTimeout(() => setShow(true), 0);
    } catch {
      // storage blocked: skip the strip rather than stack two
    }
  }, []);
  if (!show) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.82rem]" style={{ background: '#0E7080', color: '#fff' }}>
      <span>
        <b>Lens+ is coming.</b> <span className="hidden sm:inline">New tools for readers who want to go further.</span>{' '}
        <Link href="/membership" className="underline font-semibold">Join the waitlist</Link>
      </span>
      <button
        aria-label="Close"
        onClick={() => {
          setShow(false);
          try {
            window.localStorage.setItem(KEY, '1');
          } catch {
            // fine without it
          }
        }}
        className="shrink-0 -my-2 -mr-2 h-10 w-10 text-xl leading-none opacity-80 hover:opacity-100"
      >
        ×
      </button>
    </div>
  );
}
