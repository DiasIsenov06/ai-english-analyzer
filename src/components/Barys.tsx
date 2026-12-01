'use client';

import { useId } from 'react';
import './Barys.css';

type BarysMood = 'happy' | 'thinking' | 'celebrate';

const portraits: Record<BarysMood, string> = {
  happy: '/images/barys/teacher-3d-happy.webp',
  thinking: '/images/barys/teacher-3d-thinking.webp',
  celebrate: '/images/barys/teacher-3d-celebrate.webp',
};

/** Keep the shared frame stable; small placements show the same tutor in portrait. */
export default function Barys({
  mood = 'happy',
  className = '',
  label = 'Барыс — ағылшын үйренудегі серігің',
}: {
  mood?: BarysMood;
  className?: string;
  label?: string;
}) {
  const portraitId = useId();
  return (
    <div className={`barys barys-teacher barys-${mood} ${className}`}>
      <svg viewBox="0 0 360 380" role="img" aria-label={label} focusable="false">
        <defs>
          <clipPath id={`${portraitId}-clip`}><rect x="0" y="0" width="360" height="380" /></clipPath>
          <linearGradient id={`${portraitId}-fade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="white" />
            <stop offset=".82" stopColor="white" />
            <stop offset="1" stopColor="black" />
          </linearGradient>
          <mask id={`${portraitId}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width="360" height="380">
            <rect x="0" y="0" width="360" height="380" fill={`url(#${portraitId}-fade)`} />
          </mask>
        </defs>
        <ellipse className="barys-ground" cx="180" cy="368" rx="83" ry="8" fill="#050b1c" aria-hidden="true" />
        <g className="barys-float">
          <g className="barys-breathe">
            <image
              className="barys-fullbody"
              href={portraits[mood]}
              x="0"
              y="10"
              width="360"
              height="360"
              preserveAspectRatio="xMidYMid meet"
            />
            <g
              className="barys-portrait"
              clipPath={`url(#${portraitId}-clip)`}
              mask={`url(#${portraitId}-mask)`}
              aria-hidden="true"
            >
              <image href={portraits[mood]} x="-159" y="10" width="635" height="678" />
            </g>
          </g>
        </g>
        {mood === 'celebrate' && (
          <g className="barys-sparks" fill="#c9ff80" aria-hidden="true">
            <path d="m38 46 4 10 11 4-11 4-4 11-4-11-11-4 11-4Z" />
            <path d="m310 48 3 8 9 3-9 3-3 9-3-9-9-3 9-3Z" />
            <circle cx="29" cy="225" r="4" />
            <circle cx="330" cy="155" r="3" />
          </g>
        )}
      </svg>
    </div>
  );
}
