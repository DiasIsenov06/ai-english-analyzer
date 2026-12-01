'use client';

type BarysMood = 'happy' | 'thinking' | 'celebrate';

const portraits: Record<BarysMood, string> = {
  happy: '/images/barys/happy.webp',
  thinking: '/images/barys/thinking.webp',
  celebrate: '/images/barys/celebrate.webp',
};

/** Shared snow leopard artwork; the original frame keeps every caller's layout stable. */
export default function Barys({
  mood = 'happy',
  className = '',
  label = 'Барыс — ағылшын үйренудегі серігің',
}: {
  mood?: BarysMood;
  className?: string;
  label?: string;
}) {
  return (
    <div className={`barys barys-${mood} ${className}`}>
      <svg viewBox="0 0 360 380" role="img" aria-label={label} focusable="false">
        <g className="barys-float">
          <image
            href={portraits[mood]}
            x="0"
            y="10"
            width="360"
            height="360"
            preserveAspectRatio="xMidYMid meet"
          />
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
