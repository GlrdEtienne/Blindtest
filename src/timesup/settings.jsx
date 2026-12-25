// Réglages d'une partie, communs à la salle et à l'entraînement.

import { MAX_TURN, MIN_TURN } from './engine.js';
import { THEMES } from './words.js';

export function Stepper({ label, unit, value, min, max, step = 5, onChange }) {
  const clamp = (n) => Math.min(max, Math.max(min, Math.round(n) || min));
  return (
    <div class="stepper">
      <span>{label}</span>
      <button class="btn" aria-label={`${step} ${unit} de moins`} disabled={value <= min} onClick={() => onChange(clamp(value - step))}>
        −
      </button>
      <input
        key={value}
        type="number"
        inputmode="numeric"
        aria-label={label}
        defaultValue={value}
        onChange={(ev) => {
          const n = clamp(+ev.currentTarget.value);
          ev.currentTarget.value = n;
          onChange(n);
        }}
      />
      <button class="btn" aria-label={`${step} ${unit} de plus`} disabled={value >= max} onClick={() => onChange(clamp(value + step))}>
        +
      </button>
    </div>
  );
}

export function TurnLength({ value, onChange }) {
  return <Stepper label="Durée d'un tour (s)" unit="secondes" value={value} min={MIN_TURN} max={MAX_TURN} onChange={onChange} />;
}

const CUSTOM_MODES = [
  ['first', "D'abord"],
  ['mix', 'Mélangées'],
  ['only', 'Seulement'],
  ['none', 'Sans'],
];

// modes : choix proposés pour les cartes perso.
export function CardPicker({ settings, available, onChange, modes = ['first', 'mix', 'only', 'none'] }) {
  const { themes, custom } = settings;
  return (
    <div class="card">
      <h3>Cartes ({available} disponibles)</h3>
      <span class="muted small">Nos cartes perso</span>
      <div class="chips">
        {CUSTOM_MODES.filter(([id]) => modes.includes(id)).map(([id, label]) => (
          <button class={`chip ${custom === id ? 'on' : ''}`} key={id} aria-pressed={custom === id} onClick={() => onChange({ custom: id })}>
            {label}
          </button>
        ))}
      </div>
      {custom !== 'only' && (
        <>
          <span class="muted small">Thèmes</span>
          <div class="chips">
            {Object.entries(THEMES).map(([id, t]) => {
              const on = themes.includes(id);
              return (
                <button
                  class={`chip ${on ? 'on' : ''}`}
                  key={id}
                  aria-pressed={on}
                  onClick={() => onChange({ themes: on ? themes.filter((x) => x !== id) : [...themes, id] })}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
