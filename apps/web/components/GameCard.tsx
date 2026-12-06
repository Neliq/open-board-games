'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Card } from '@obg/ui/components/card';
import type { Preview } from '../lib/games';

/**
 * A catalog card whose top shows a still of the game; hovering or tabbing into the card plays a
 * short muted clip of bots playing it. The clip is fetched only on first hover and never plays
 * when the reader prefers reduced motion.
 */
export function GameCard(p: { accent: string; preview?: Preview; alt: string; children: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const start = () => {
    const v = video.current;
    if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    v.play().then(
      () => setPlaying(!v.paused),
      () => {},
    );
  };
  const stop = () => {
    const v = video.current;
    setPlaying(false);
    if (!v) return;
    v.pause();
    v.currentTime = 0;
  };

  return (
    <Card
      className="overflow-hidden pt-0"
      style={{ borderTopColor: p.accent, borderTopWidth: 4 }}
      onPointerEnter={start}
      onPointerLeave={stop}
      onFocus={start}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) stop();
      }}
    >
      {p.preview && (
        <div className="relative aspect-[16/10] overflow-hidden bg-muted">
          <img
            src={p.preview.poster}
            alt={p.alt}
            width={720}
            height={450}
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
          <video
            ref={video}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden
            tabIndex={-1}
            className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${playing ? 'opacity-100' : 'opacity-0'}`}
          >
            <source src={p.preview.webm} type="video/webm" />
            <source src={p.preview.mp4} type="video/mp4" />
          </video>
        </div>
      )}
      {p.children}
    </Card>
  );
}
