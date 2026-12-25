// Écran de jeu, identique sur le téléphone de l'hôte et des joueurs.
// `s` vient de viewFor() ; `act` envoie une action à l'hôte.

import { useEffect, useRef, useState } from 'preact/hooks';
import { profileKey } from '../profiles.js';
import { ROUNDS, TEAMS } from './engine.js';
import { computeStats, loadGames, rankStats } from './library.js';
import { StatsTable } from './home.jsx';

let audio = null;
// iPhone : le son n'est autorisé qu'après avoir touché l'écran.
function unlockAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
  } catch {
    // pas de son : pas grave
  }
}

function buzz() {
  navigator.vibrate?.([200, 80, 300]);
  if (!audio) return;
  for (const [at, freq] of [[0, 660], [0.22, 440]]) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(audio.destination);
    osc.start(audio.currentTime + at);
    osc.stop(audio.currentTime + at + 0.2);
  }
}

// Sonne à la fin de chaque tour.
export function useTurnSound(phase) {
  const prevPhase = useRef(phase);
  useEffect(() => {
    if (prevPhase.current === 'turn' && phase !== 'turn') buzz();
    prevPhase.current = phase;
  }, [phase]);
  useEffect(() => {
    document.addEventListener('pointerdown', unlockAudio);
    return () => document.removeEventListener('pointerdown', unlockAudio);
  }, []);
}

function Timer({ endsAt, durationMs }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const left = Math.min(durationMs, Math.max(0, endsAt - now));
  return (
    <div class={`countdown tu-timer ${left <= 10000 ? 'urgent' : ''}`} role="timer">
      <div class="countdown-bar" style={{ width: `${(left / durationMs) * 100}%` }} />
      <span>{Math.ceil(left / 1000)}</span>
    </div>
  );
}

// En 1v1, une équipe porte le nom de son seul joueur.
export function TeamName({ s, i }) {
  const player = s.settings.duel && s.phase !== 'lobby' ? s.players[s.teams[i].members[0]] : null;
  const name = player?.name || (s.settings.duel ? `Joueur ${i + 1}` : TEAMS[i].name);
  return <b style={{ color: TEAMS[i].color }}>{name}</b>;
}

export function Teams({ s, onJoin, children }) {
  return (
    <div class="teams">
      {s.teams.map((t, i) => (
        <div class="card team" key={i} style={{ borderColor: TEAMS[i].color }}>
          <TeamName s={s} i={i} />
          {t.members.map((pid) => (
            <div class={`member ${pid === s.you ? 'me' : ''}`} key={pid}>
              <span>
                {s.players[pid].local ? '📵 ' : s.connected.includes(pid) ? '' : '⚪ '}
                {s.players[pid].name}
              </span>
              {children?.(pid, i)}
            </div>
          ))}
          {onJoin && !t.members.includes(s.you) && (
            <button class="btn small ghost" onClick={() => onJoin(i)}>
              Rejoindre
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Guessers({ s }) {
  if (s.settings.duel) return <TeamName s={s} i={1 - s.currentTeam} />;
  return (
    <>
      les <TeamName s={s} i={s.currentTeam} />
    </>
  );
}

function Scores({ s }) {
  const order = s.teams.map((_, i) => i).sort((a, b) => s.teams[b].total - s.teams[a].total);
  const rounds = Array.from({ length: s.rounds }, (_, i) => i);
  return (
    <div class="card">
      <h3>Score</h3>
      <table class="lb">
        <thead>
          <tr>
            <th>{s.settings.duel ? 'Joueur' : 'Équipe'}</th>
            {rounds.map((r) => (
              <th key={r}>M{r + 1}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {order.map((i) => (
            <tr key={i}>
              <td>
                <TeamName s={s} i={i} />
                {!s.settings.duel && <div class="muted small">{s.teams[i].members.map((p) => s.players[p].name).join(', ')}</div>}
              </td>
              {rounds.map((r) => (
                <td key={r}>{r < s.round ? s.teams[i].scores[r] : '–'}</td>
              ))}
              <td>
                <b>{s.teams[i].total}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoundHead({ s }) {
  const r = ROUNDS[s.round - 1];
  return (
    <div class="round-head">
      <b>
        Manche {s.round}/{s.rounds} · {r.title}
      </b>
      <span class="muted small">
        {s.left} {s.left > 1 ? 'cartes restantes' : 'carte restante'} sur {s.totalCards}
      </span>
    </div>
  );
}

function Ready({ s, act, hostControls }) {
  const name = s.players[s.currentPid].name;
  const mates = s.guessers.map((p) => s.players[p].name);
  const itsMe = s.currentPid === s.you;
  return (
    <>
      <div class="card center">
        {s.controls ? (
          <>
            <p class="buzzed-name">{itsMe ? 'À toi de faire deviner !' : `Passe le téléphone à ${name}`}</p>
            <p>
              {mates.join(', ')} {mates.length > 1 ? 'devinent' : 'devine'}. {ROUNDS[s.round - 1].rule}
            </p>
            <button class="btn primary big" onClick={() => act({ type: 'start' })}>
              C'est parti : {s.turnSec} s ▶
            </button>
          </>
        ) : (
          <>
            <p class="buzzed-name">{name}</p>
            <p>
              se prépare à faire deviner <Guessers s={s} />.
            </p>
            {s.guessers.includes(s.you) && <p class="big">Prépare-toi à deviner 👂</p>}
            <p class="muted small">{ROUNDS[s.round - 1].rule}</p>
          </>
        )}
        {hostControls}
      </div>
      {s.lastTurn && (
        <div class="card">
          <h3>
            Tour de {s.lastTurn.name} : +{s.lastTurn.words.length}
            {!s.settings.duel && (
              <>
                {' '}
                pour les <TeamName s={s} i={s.lastTurn.team} />
              </>
            )}
          </h3>
          <p class="muted small">{s.lastTurn.words.join(' · ') || 'Aucune carte trouvée.'}</p>
        </div>
      )}
      <Scores s={s} />
    </>
  );
}

export function Turn({ s, act, endsAt }) {
  const count = `${s.foundCount} ${s.foundCount > 1 ? 'trouvées' : 'trouvée'}`;
  if (s.card) {
    return (
      <>
        <Timer endsAt={endsAt} durationMs={s.turnSec * 1000} />
        <div class="word-card" key={s.card.id}>
          {s.card.text}
        </div>
        <button class="btn found" onClick={() => act({ type: 'found', id: s.card.id })}>
          ✅ Trouvé !
        </button>
        {s.round > 1 ? (
          <button class="btn big" disabled={!s.canPass} onClick={() => act({ type: 'pass', id: s.card.id })}>
            ⏭ Passer
          </button>
        ) : (
          <p class="muted small center">Manche 1 : interdit de passer.</p>
        )}
        <p class="center">{count}</p>
      </>
    );
  }
  const mine = s.guessers.includes(s.you);
  return (
    <>
      <Timer endsAt={endsAt} durationMs={s.turnSec * 1000} />
      <div class="card center">
        <p class="buzzed-name">{mine ? 'Devine !' : 'Chut 🤫'}</p>
        <p>
          {s.players[s.currentPid].name} fait deviner <Guessers s={s} />.
        </p>
        <p class="big">{count}</p>
      </div>
    </>
  );
}

export function Review({ s, act, hostControls }) {
  if (!s.review) {
    return (
      <div class="card center">
        <p class="big">⏰ Tour terminé</p>
        <p class="muted">{s.players[s.currentPid].name} vérifie les cartes trouvées…</p>
        {hostControls}
      </div>
    );
  }
  const n = s.review.filter((r) => r.ok).length;
  return (
    <div class="card">
      <h3>⏰ Tour terminé : vérifie les cartes</h3>
      <p class="muted small">Touche une carte pour corriger une erreur.</p>
      {s.review.map((r) => (
        <button class={`result review ${r.ok ? 'ok' : ''}`} key={r.id} aria-pressed={r.ok} onClick={() => act({ type: 'toggle', id: r.id })}>
          <span>{r.ok ? '✅' : '❌'}</span>
          <span>
            {r.text}
            {r.pending && <span class="muted small"> (carte en cours à la fin du temps)</span>}
          </span>
        </button>
      ))}
      <button class="btn primary big" onClick={() => act({ type: 'validate' })}>
        Valider : +{n} {n > 1 ? 'points' : 'point'}
      </button>
    </div>
  );
}

function End({ s }) {
  const best = Object.entries(s.stats)
    .filter(([pid]) => s.teams.some((t) => t.members.includes(pid)))
    .sort(([, a], [, b]) => b.found - a.found);
  return (
    <>
      <div class="card center">
        <p class="buzzed-name">🏆 {s.winners.length > 1 ? 'Égalité !' : 'Victoire !'}</p>
        <p class="big">
          {s.winners.map((i, k) => (
            <span key={i}>
              {k > 0 && ' et '}
              <TeamName s={s} i={i} />
            </span>
          ))}
        </p>
      </div>
      <Scores s={s} />
      <div class="card">
        <h3>Qui a le mieux fait deviner ?</h3>
        {best.map(([pid, st]) => (
          <div class={`row ${pid === s.you ? 'me' : ''}`} key={pid}>
            <span>{s.players[pid].name}</span>
            <span class="muted small">
              {st.found} {st.found > 1 ? 'cartes' : 'carte'} · record {st.best} en un tour
            </span>
          </div>
        ))}
      </div>
      <StatsTable
        rows={rankStats(computeStats(loadGames()))}
        highlight={Object.values(s.players).map((p) => profileKey(p.name))}
      />
    </>
  );
}

// lobbyExtra : contenu de la salle d'attente ; readyControls, reviewControls : boutons de l'hôte.
export function GameView({ s, endsAt, act, lobbyExtra, readyControls, reviewControls, roundControls }) {
  useTurnSound(s.phase);

  const isHost = s.you === 'host';
  return (
    <>
      {s.phase === 'lobby' && !isHost && (
        <>
          <div class="card center">
            <p class="big">⏳ Tu es dans la salle !</p>
            <p class="muted">
              {s.settings.duel ? 'Mode 1v1, ' : ''}
              {s.settings.words} mots, {s.rounds} manches, tours de {s.turnSec} s. {s.settings.duel ? '' : 'Choisis ton équipe, '}l'hôte lance la partie.
            </p>
          </div>
          <Teams s={s} onJoin={s.settings.duel ? null : (team) => act({ type: 'team', team })} />
        </>
      )}
      {s.phase === 'lobby' && lobbyExtra}

      {['ready', 'turn', 'review'].includes(s.phase) && <RoundHead s={s} />}
      {s.phase === 'ready' && <Ready s={s} act={act} hostControls={readyControls} />}
      {s.phase === 'turn' && <Turn s={s} act={act} endsAt={endsAt} />}
      {s.phase === 'review' && <Review s={s} act={act} hostControls={reviewControls} />}

      {s.phase === 'roundEnd' && (
        <>
          <div class="card center">
            <p class="big">Fin de la manche {s.round} 🎉</p>
            <p>
              Manche {s.round + 1} : <b>{ROUNDS[s.round].title.toLowerCase()}</b>, avec les mêmes cartes.
            </p>
            <p class="muted small">{ROUNDS[s.round].rule}</p>
            {roundControls || <p class="muted">L'hôte lance la suite.</p>}
          </div>
          <Scores s={s} />
        </>
      )}
      {s.phase === 'end' && <End s={s} />}
    </>
  );
}
