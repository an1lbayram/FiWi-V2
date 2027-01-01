import React, { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { STORE_URL, isCelebrating, nextCelebrationCheck } from '../celebration';

// Signal waves leaving the app icon on both sides: radius and half angle.
const WAVES = [[92, 34], [124, 31], [156, 28], [188, 25]];

// Pieces thrown out by the waves: x, y, rotation, tone and shape.
const PIECES = [
  [-128, -82, 24, 'sun', 'bar'], [-70, -104, -38, 'pale', 'dot'], [-16, -92, 62, 'cyan', 'bar'],
  [48, -106, 12, 'sun', 'dot'], [96, -88, -52, 'pale', 'bar'], [168, -98, 34, 'cyan', 'dot'],
  [-196, -76, 70, 'cyan', 'bar'], [206, -44, 18, 'sun', 'bar'], [-212, 34, -28, 'pale', 'dot'],
  [198, 62, 48, 'pale', 'bar'], [134, 92, -64, 'sun', 'dot'], [58, 98, 16, 'cyan', 'bar'],
  [-34, 104, -22, 'pale', 'bar'], [-92, 90, 40, 'sun', 'bar'], [-164, 86, 72, 'cyan', 'dot']
];

const wave = (radius, degrees, side) => {
  const angle = (degrees * Math.PI) / 180;
  const x = (side * radius * Math.cos(angle)).toFixed(1);
  const y = (radius * Math.sin(angle)).toFixed(1);
  return `M${x} -${y}A${radius} ${radius} 0 0 ${side > 0 ? 1 : 0} ${x} ${y}`;
};

/** Microsoft Store poster of the home page. Renders nothing once the month is over. */
export default function StoreCelebration() {
  const { t } = useLanguage();
  const [active, setActive] = useState(() => isCelebrating());

  // A page left open over the end of the month drops the poster by itself.
  useEffect(() => {
    if (!active) return undefined;
    let timer;
    const schedule = () => { timer = setTimeout(check, nextCelebrationCheck()); };
    const check = () => (isCelebrating() ? schedule() : setActive(false));
    schedule();
    return () => clearTimeout(timer);
  }, [active]);

  if (!active) return null;

  return (
    <section className="celebration" aria-labelledby="celebration-title" data-testid="store-celebration">
      <div className="celebration-copy">
        <h2 className="celebration-title" id="celebration-title">{t('storeTitle')}</h2>
        <p className="celebration-text">{t('storeText')}</p>
        <a className="celebration-link" href={STORE_URL} target="_blank" rel="noopener noreferrer">
          {t('storeOpen')}
          <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      </div>
      <svg className="celebration-art" viewBox="-220 -120 440 240" aria-hidden="true" focusable="false">
        {WAVES.map(([radius, degrees], index) => (
          <g className="celebration-wave" key={radius} style={{ '--i': index }}>
            <path d={wave(radius, degrees, 1)} />
            <path d={wave(radius, degrees, -1)} />
          </g>
        ))}
        {PIECES.map(([x, y, rotate, tone, shape], index) => (
          <g
            className={`celebration-piece is-${tone}`}
            key={`${x},${y}`}
            style={{ '--x': `${x}px`, '--y': `${y}px`, '--r': `${rotate}deg`, '--d': `${(index % 5) * 50}ms` }}
          >
            {shape === 'dot' ? <circle r="5" /> : <rect x="-9" y="-3.5" width="18" height="7" rx="3.5" />}
          </g>
        ))}
        {/* The icon of the Store app */}
        <g className="celebration-mark">
          <rect x="-56" y="-56" width="112" height="112" rx="23" />
          <path d="M-35.5-9.8a50.4 50.4 0 0 1 71 0M-22 5.6a31.3 31.3 0 0 1 44 0" />
          <circle cy="24.8" r="8" />
        </g>
      </svg>
    </section>
  );
}
