// Entraînement : un seul téléphone, pas de salle, rien n'est enregistré dans les stats.

import { useEffect, useRef, useState } from 'preact/hooks';
import { currentName } from '../people.js';
import { useWakeLock } from '../ui.jsx';
import * as e from './engine.js';
import { activeCards, loadCards } from './library.js';
import { CardPicker, TurnLength } from './settings.jsx';
import { Review, Turn, useTurnSound } from './view.jsx';

const LABELS = ['Parole libre', 'Un seul mot', 'Mime'];

export function TimesUpTraining({ onExit }) {
  const gameRef = useRef(null);
  if (!gameRef.current) gameRef.current = e.newTraining(currentName());
  const g = gameRef.current;
  const [, setTick] = useState(0);
  const [bests, setBests] = useState({}); // record de la séance, par manche et durée
  const timerRef = useRef(null);
  const update = () => setTick((t) => t + 1);

  useWakeLock(true);
  useTurnSound(g.phase);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const cards = e.availableCards({ ...g.settings, customCards: activeCards(loadCards()) });
  const playing = g.phase === 'turn' || g.phase === 'review';
  const round = g.trainingRound;
  const seconds = e.turnSec(g);
  const bestKey = `${round}-${seconds}`;

  const start = () => {
    e.readyTraining(g, cards);
    e.startTurn(g);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      e.endTurn(g);
      update();
    }, seconds * 1000);
    update();
    window.scrollTo(0, 0);
  };

  const act = (msg) => {
    if (msg.type === 'found') e.markFound(g, msg.id);
    else if (msg.type === 'pass') e.passCard(g, msg.id);
    else if (msg.type === 'toggle') e.toggleReview(g, msg.id);
    else if (msg.type === 'validate') {
      e.validateTurn(g);
      const n = g.lastTurn.words.length;
      setBests((b) => ({ ...b, [bestKey]: Math.max(b[bestKey] || 0, n) }));
    }
    if (g.phase !== 'turn') clearTimeout(timerRef.current);
    update();
  };

  const s = playing ? e.viewFor(g, e.HOST_PID) : null;

  return (
    <div class="screen">
      <header class="bar">
        <b>🏋️ Entraînement</b>
        <button class="btn small ghost" onClick={onExit}>
          Quitter
        </button>
      </header>

      {playing && (
        <div class="round-head">
          <b>{e.ROUNDS[round - 1].title}</b>
        </div>
      )}
      {g.phase === 'turn' && <Turn s={s} act={act} endsAt={g.turn.endsAt} />}
      {g.phase === 'review' && <Review s={s} act={act} />}

      {!playing && (
        <>
          {g.lastTurn && (
            <div class="card center">
              <p class="buzzed-name">
                {g.lastTurn.words.length} {g.lastTurn.words.length > 1 ? 'cartes trouvées' : 'carte trouvée'}
              </p>
              {g.lastTurn.words.length > 0 && <p class="muted small">{g.lastTurn.words.join(' · ')}</p>}
            </div>
          )}
          <div class="card">
            <h3>Manche à travailler</h3>
            <div class="chips">
              {LABELS.map((label, i) => (
                <button
                  class={`chip ${round === i + 1 ? 'on' : ''}`}
                  key={label}
                  aria-pressed={round === i + 1}
                  onClick={() => {
                    g.trainingRound = i + 1;
                    update();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <p class="muted small">{e.ROUNDS[round - 1].rule}</p>
            {bests[bestKey] != null && (
              <p class="small">
                Record de la séance : <b>{bests[bestKey]}</b> en {seconds} s
              </p>
            )}
            <TurnLength
              value={seconds}
              onChange={(n) => {
                g.settings.turnSec = n;
                update();
              }}
            />
          </div>
          <button class="btn primary big" disabled={!cards.length} onClick={start}>
            {g.lastTurn ? 'Encore un tour' : "C'est parti"} : {seconds} s ▶
          </button>
          <CardPicker
            settings={g.settings}
            available={cards.length}
            modes={['mix', 'only', 'none']}
            onChange={(patch) => {
              Object.assign(g.settings, patch);
              g.pile = []; // nouveau tirage avec ces réglages
              update();
            }}
          />
        </>
      )}
    </div>
  );
}
