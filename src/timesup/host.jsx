// Téléphone de l'hôte : garde l'état de la partie, tient le chrono
// et envoie à chacun ce qu'il a le droit de voir.

import { useEffect, useRef, useState } from 'preact/hooks';
import QRCode from 'qrcode';
import { APP_VERSION, TIMESUP_PREFIX } from '../config.js';
import { createHost, randomCode } from '../net.js';
import { RefreshButton, hardRefresh, useOnWake, useWakeLock } from '../ui.jsx';
import { CustomCards } from './cards.jsx';
import * as e from './engine.js';
import { activeCards, loadCards, loadGames, loadSeen, markSeen, mergeCards, mergeGames, saveCards, saveGames } from './library.js';
import { GameView, Teams } from './view.jsx';
import { THEMES } from './words.js';

const SAVE_KEY = 'tu.host.game';
const { HOST_PID } = e;

export function loadSavedTimesUp() {
  try {
    const g = JSON.parse(localStorage.getItem(SAVE_KEY));
    return g && g.phase !== 'end' ? g : null;
  } catch {
    return null;
  }
}

export function clearSavedTimesUp() {
  localStorage.removeItem(SAVE_KEY);
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function TimesUpHost({ resume, hostName, onExit }) {
  const gameRef = useRef(null);
  if (!gameRef.current) gameRef.current = resume || e.newGame(randomCode(), hostName);
  const g = gameRef.current;
  const netRef = useRef(null);
  const timerRef = useRef(null);
  const [, setTick] = useState(0);
  const [netStatus, setNetStatus] = useState('Ouverture de la salle…');
  const [newerVersion, setNewerVersion] = useState(false);
  const [error, setError] = useState(null);

  useWakeLock(true);

  const connected = () => netRef.current?.connected() || new Set();
  const poolOptions = () => ({
    themes: g.settings.themes,
    custom: g.settings.custom,
    customCards: activeCards(loadCards()),
  });

  const commit = () => {
    if (g.phase === 'end' && !g.recorded) {
      g.recorded = true;
      const record = e.gameRecord(g);
      saveGames(mergeGames(loadGames(), [record]));
      netRef.current?.broadcast(() => ({ type: 'sync', games: [record] }));
    }
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    } catch {
      // stockage plein : pas bloquant
    }
    netRef.current?.broadcast((pid) => ({ ...e.viewFor(g, pid, connected()), version: APP_VERSION }));
    setTick((t) => t + 1);
  };

  const armTimer = () => {
    clearTimeout(timerRef.current);
    if (g.phase !== 'turn') return;
    timerRef.current = setTimeout(() => {
      e.endTurn(g);
      commit();
    }, Math.max(0, g.turn.endsAt - Date.now()));
  };

  const startGame = () => {
    const options = poolOptions();
    const problem = e.startProblem(g, e.availableCards(options).length);
    setError(problem);
    if (problem) return;
    const cards = e.pickCards(options, g.settings.words, loadSeen());
    markSeen(cards.map((c) => c.id));
    e.startGame(g, cards, { id: newId() });
    commit();
    window.scrollTo(0, 0);
  };

  // Cartes et parties reçues d'un téléphone : on garde, et on fait suivre les cartes aux autres.
  const receive = ({ cards, games }) => {
    if (Array.isArray(games)) saveGames(mergeGames(loadGames(), games));
    if (Array.isArray(cards) && cards.length) {
      saveCards(mergeCards(loadCards(), cards));
      netRef.current?.broadcast(() => ({ type: 'sync', cards }));
    }
  };

  const onMessage = (pid, msg) => {
    switch (msg?.type) {
      case 'hello': {
        if (msg.version && msg.version !== 'dev' && APP_VERSION !== 'dev' && +msg.version > +APP_VERSION) setNewerVersion(true);
        e.addPlayer(g, pid, msg.name);
        receive({ cards: msg.cards });
        const games = loadGames();
        const theirs = new Set(Array.isArray(msg.gameIds) ? msg.gameIds : []);
        netRef.current.send(pid, {
          type: 'sync',
          cards: Object.values(loadCards()),
          games: Object.values(games).filter((x) => !theirs.has(x.id)),
          wantGames: [...theirs].filter((id) => !games[id]),
        });
        break;
      }
      case 'sync':
        receive(msg);
        break;
      case 'team':
        e.movePlayer(g, pid, msg.team);
        break;
      default:
        // Actions de jeu : seulement pour celui qui tient les boutons.
        if (g.phase === 'lobby' || g.phase === 'end' || !e.controls(g, pid)) return;
        if (msg?.type === 'start') e.startTurn(g);
        else if (msg?.type === 'found') e.markFound(g, msg.id);
        else if (msg?.type === 'pass') e.passCard(g, msg.id);
        else if (msg?.type === 'toggle') e.toggleReview(g, msg.id);
        else if (msg?.type === 'validate') e.validateTurn(g);
        else return;
        armTimer();
    }
    commit();
  };
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    netRef.current = createHost(g.code, {
      prefix: TIMESUP_PREFIX,
      onMessage: (pid, msg) => onMessageRef.current(pid, msg),
      onPlayerLeft: () => commit(),
      onStatus: setNetStatus,
      onReady: () => commit(),
      onIdTaken: () => {
        if (resume) return null;
        g.code = randomCode();
        return g.code;
      },
    });
    armTimer();
    const heartbeat = setInterval(commit, 5000);
    return () => {
      clearInterval(heartbeat);
      clearTimeout(timerRef.current);
      netRef.current?.destroy();
    };
  }, []);

  useOnWake(() => netRef.current?.wake());

  const s = e.viewFor(g, HOST_PID, connected());
  const does = (fn) => () => {
    fn();
    commit();
  };
  const takeover = does(() => (g.takeover = true));

  return (
    <div class="screen">
      <header class="bar">
        <div>
          Salle <b class="code">{g.code}</b>
        </div>
        <div class="row-buttons">
          <RefreshButton />
          <button
            class="btn small ghost"
            onClick={() => {
              if (!confirm('Quitter la partie ? Les joueurs seront déconnectés.')) return;
              clearSavedTimesUp();
              onExit();
            }}
          >
            Quitter
          </button>
        </div>
      </header>
      {netStatus && <p class="status">{netStatus}</p>}
      {newerVersion && (
        <p class="status">
          Une nouvelle version du jeu est disponible.{' '}
          <button class="btn small" onClick={hardRefresh}>
            Mettre à jour
          </button>{' '}
          (puis « Reprendre la partie »)
        </p>
      )}

      <GameView
        s={s}
        endsAt={g.turn?.endsAt || 0}
        act={(msg) => onMessage(HOST_PID, msg)}
        lobbyExtra={
          <Lobby g={g} s={s} commit={commit} error={error} clearError={() => setError(null)} onStart={startGame} available={e.availableCards(poolOptions()).length}>
            <CustomCards
              me={g.players[HOST_PID].name}
              onChange={(cards) => {
                receive({ cards });
                commit();
              }}
            />
          </Lobby>
        }
        readyControls={
          <div class="row-buttons wrap">
            {!s.controls && (
              <button class="btn small ghost" onClick={takeover}>
                Jouer sur mon téléphone
              </button>
            )}
            {!g.settings.duel && (
              <button class="btn small ghost" onClick={does(() => e.skipPlayer(g))}>
                Passer au joueur suivant
              </button>
            )}
          </div>
        }
        reviewControls={
          <button class="btn small ghost" onClick={takeover}>
            Vérifier à sa place
          </button>
        }
        roundControls={
          <button class="btn primary big" onClick={does(() => e.nextRound(g))}>
            Lancer la manche {g.round + 1} ▶
          </button>
        }
      />

      {g.phase === 'end' && (
        <button class="btn primary big" onClick={does(() => e.backToLobby(g))}>
          Rejouer
        </button>
      )}
    </div>
  );
}

const CUSTOM_MODES = [
  ['first', "D'abord"],
  ['mix', 'Mélangées'],
  ['only', 'Seulement'],
  ['none', 'Sans'],
];

function Lobby({ g, s, commit, error, clearError, onStart, available, children }) {
  const [qr, setQr] = useState(null);
  const [guest, setGuest] = useState('');
  const joinUrl = `${location.origin}${import.meta.env.BASE_URL}?jeu=timesup&salle=${g.code}`;
  useEffect(() => {
    QRCode.toDataURL(joinUrl, { margin: 1, width: 360 }).then(setQr);
  }, [joinUrl]);
  const set = (patch) => {
    Object.assign(g.settings, patch);
    commit();
  };
  const setWords = (n) => set({ words: Math.min(e.MAX_WORDS, Math.max(e.MIN_WORDS, Math.round(n) || e.MIN_WORDS)) });
  const { words, themes, custom, mime, duel } = g.settings;

  return (
    <>
      <div class="card center">
        <p>Tes amis scannent ce QR code, ou ouvrent Time's Up avec le code :</p>
        <div class="code big">{g.code}</div>
        {qr && <img class="qr" src={qr} alt="QR code pour rejoindre" />}
      </div>

      <div class="card">
        <h3>Joueurs</h3>
        <div class="chips">
          {[
            [false, '👥 Équipes'],
            [true, '⚔️ 1v1'],
          ].map(([value, label]) => (
            <button
              class={`chip ${!!duel === value ? 'on' : ''}`}
              key={label}
              aria-pressed={!!duel === value}
              onClick={() => {
                if (!!duel === value) return;
                e.setDuel(g, value);
                clearError();
                commit();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p class="muted small">
          {duel
            ? "À 2 joueurs : chacun son tour fait deviner l'autre. Chaque carte trouvée rapporte 1 point à celui qui fait deviner."
            : "Touche ⇄ pour changer un joueur d'équipe."}
        </p>
        <Teams s={s}>
          {(pid, team) => (
            <span class="member-buttons">
              {!duel && (
                <button
                  class="btn small ghost"
                  aria-label={`Changer ${g.players[pid].name} d'équipe`}
                  onClick={() => {
                    e.movePlayer(g, pid, (team + 1) % g.teams.length);
                    commit();
                  }}
                >
                  ⇄
                </button>
              )}
              {pid !== HOST_PID && (
                <button
                  class="btn small ghost"
                  aria-label={`Retirer ${g.players[pid].name}`}
                  onClick={() => {
                    e.removePlayer(g, pid);
                    commit();
                  }}
                >
                  ✕
                </button>
              )}
            </span>
          )}
        </Teams>
        {!duel && (
          <>
            <label class="inline">
              Nombre d'équipes
              <select
                value={g.teams.length}
                onChange={(ev) => {
                  e.dealTeams(g, +ev.currentTarget.value);
                  commit();
                }}
              >
                {[2, 3, 4].map((n) => (
                  <option value={n}>{n}</option>
                ))}
              </select>
            </label>
            <button
              class="btn"
              onClick={() => {
                e.dealTeams(g, g.teams.length, e.shuffle(Object.keys(g.players)));
                commit();
              }}
            >
              🎲 Mélanger les équipes
            </button>
          </>
        )}
        <form
          class="search"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!guest.trim()) return;
            e.addPlayer(g, `local-${newId()}`, guest, true);
            setGuest('');
            commit();
          }}
        >
          <input
            value={guest}
            maxLength={20}
            onInput={(ev) => setGuest(ev.currentTarget.value)}
            placeholder="Joueur sans téléphone"
            aria-label="Prénom d'un joueur sans téléphone"
            autocomplete="off"
          />
          <button class="btn" disabled={!guest.trim()}>
            Ajouter
          </button>
        </form>
      </div>

      <div class="card">
        <h3>Partie</h3>
        <div class="stepper">
          <span>Nombre de mots</span>
          <button class="btn" aria-label="5 mots de moins" onClick={() => setWords(words - 5)}>
            −
          </button>
          <input
            key={words}
            type="number"
            inputmode="numeric"
            aria-label="Nombre de mots"
            defaultValue={words}
            onChange={(ev) => setWords(+ev.currentTarget.value)}
          />
          <button class="btn" aria-label="5 mots de plus" onClick={() => setWords(words + 5)}>
            +
          </button>
        </div>
        <ol class="rounds">
          <li>Autant de mots qu'on veut, interdit de passer</li>
          <li>Un seul mot, on peut passer</li>
          <li class={mime ? '' : 'off'}>Mime, on peut passer</li>
        </ol>
        <label class="check">
          <input type="checkbox" checked={mime} onChange={(ev) => set({ mime: ev.currentTarget.checked })} />
          Jouer la manche 3 (mime)
        </label>
      </div>

      <div class="card">
        <h3>Cartes ({available} disponibles)</h3>
        <span class="muted small">Nos cartes perso</span>
        <div class="chips">
          {CUSTOM_MODES.map(([id, label]) => (
            <button class={`chip ${custom === id ? 'on' : ''}`} key={id} aria-pressed={custom === id} onClick={() => set({ custom: id })}>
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
                    onClick={() => set({ themes: on ? themes.filter((x) => x !== id) : [...themes, id] })}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {children}

      {error && <p class="error">{error}</p>}
      <button class="btn primary big" onClick={onStart}>
        Lancer la partie ▶
      </button>
    </>
  );
}
