'use client';

import { useEffect, useState } from 'react';

// Reads the story aloud with the browser's own voice. Free, nothing is sent anywhere.
export function ListenButton({ text }: { text: string }) {
  const [supported, setSupported] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => setSupported(typeof window !== 'undefined' && 'speechSynthesis' in window));
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  if (!supported) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    if (playing) {
      synth.cancel();
      setPlaying(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN';
    u.onend = () => setPlaying(false);
    u.onerror = () => setPlaying(false);
    synth.cancel();
    synth.speak(u);
    setPlaying(true);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={playing}
      className="inline-flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-wide px-2.5 py-1 rounded-full border hover:opacity-80"
      style={{ borderColor: 'var(--border)', color: playing ? 'var(--brand-soft)' : 'var(--text-on-ink-dim)' }}
    >
      <span aria-hidden>{playing ? '■' : '▶'}</span> {playing ? 'Stop' : 'Listen'}
    </button>
  );
}
