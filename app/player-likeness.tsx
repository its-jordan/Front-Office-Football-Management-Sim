'use client';

const SKIN_TONES = [
  '#F5D0B5',
  '#E8B894',
  '#D59B72',
  '#B87954',
  '#945B3C',
  '#70432F',
  '#4E3025',
] as const;

export function getDefaultLikenessTone(playerId: string) {
  let hash = 2166136261;
  for (let index = 0; index < playerId.length; index += 1) {
    hash ^= playerId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % SKIN_TONES.length;
}

function normalizeTone(tone: number) {
  return Math.max(0, Math.min(SKIN_TONES.length - 1, Math.trunc(tone)));
}

export function PlayerLikeness({
  playerId,
  tone,
  primaryColor = '#34445C',
  className = '',
}: {
  playerId: string;
  tone?: number;
  primaryColor?: string;
  className?: string;
}) {
  const likenessTone =
    tone === undefined ? getDefaultLikenessTone(playerId) : normalizeTone(tone);
  const skin = SKIN_TONES[likenessTone];
  const hairStyle = getDefaultLikenessTone(`${playerId}-hair`) % 3;

  return (
    <span
      className={`player-likeness ${className}`}
      role='img'
      aria-label='Player likeness'>
      <svg viewBox='0 0 72 72' aria-hidden='true' focusable='false'>
        <circle cx='36' cy='36' r='36' fill='#202735' />
        <path
          d='M9 72c2-15 12-23 27-23s25 8 27 23'
          fill={primaryColor}
        />
        <path d='M29 43h14v14H29z' fill={skin} />
        <ellipse cx='36' cy='32' rx='17' ry='21' fill={skin} />
        {hairStyle === 0 ? (
          <path
            d='M19 30c-2-14 5-23 17-23 13 0 19 9 17 23l-4 3-2-12c-7 3-16 3-23 0l-2 12z'
            fill='#241F20'
          />
        ) : hairStyle === 1 ? (
          <path
            d='M18 29c-3-7 1-13 5-15 1-7 8-10 13-7 6-4 14 0 15 7 5 3 6 9 3 15l-5 2-2-10c-7 4-17 4-24 0l-1 10z'
            fill='#241F20'
          />
        ) : (
          <path
            d='M20 26c0-12 6-19 16-19s16 7 16 19l-5 3-2-10c-6 3-12 3-18 0l-2 10z'
            fill='#352A28'
          />
        )}
        <path d='M28 34h3m12 0h3' stroke='#352A28' strokeWidth='2' />
        <path
          d='M32 43c2 2 6 2 8 0'
          fill='none'
          stroke='#854F40'
          strokeLinecap='round'
          strokeWidth='1.5'
        />
      </svg>
    </span>
  );
}

export function LikenessPicker({
  playerId,
  tone,
  primaryColor,
  onChange,
}: {
  playerId: string;
  tone?: number;
  primaryColor?: string;
  onChange: (tone: number) => void;
}) {
  const selectedTone =
    tone === undefined ? getDefaultLikenessTone(playerId) : normalizeTone(tone);

  return (
    <div className='likeness-picker' role='group' aria-label='Player likeness'>
      {SKIN_TONES.map((skinTone, index) => (
        <button
          className='likeness-choice'
          type='button'
          key={skinTone}
          aria-label={`Skin tone ${index + 1}`}
          aria-pressed={selectedTone === index}
          title={`Skin tone ${index + 1}`}
          onClick={() => onChange(index)}>
          <PlayerLikeness
            playerId={playerId}
            tone={index}
            primaryColor={primaryColor}
          />
        </button>
      ))}
    </div>
  );
}
