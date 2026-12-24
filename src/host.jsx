// Écran de l'hôte : il garde l'état de la partie, pilote Spotify
// et envoie l'état aux téléphones des joueurs.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import QRCode from 'qrcode';
import * as sp from './spotify.js';
import { createHost, randomCode } from './net.js';
import { APP_VERSION } from './config.js';
import { defaultDevice, deviceKind, findDevice, isUsable } from './devices.js';
import { autoGrade, computePoints, normalize } from './scoring.js';
import {
  applyGame,
  exportProfiles,
  importProfiles,
  leaderboard,
  loadProfiles,
  mergeProfiles,
  profileKey,
  saveProfiles,
} from './profiles.js';
import {
  AnswerForm,
  BuzzAttempts,
  Countdown,
  Leaderboard,
  RefreshButton,
  hardRefresh,
  RANDOM_QUERY,
  RoundResults,
  Scoreboard,
  SearchPicker,
  TrackCard,
  useOnWake,
  useWakeLock,
} from './ui.jsx';

const SAVE_KEY = 'bt.host.game';
const HOST_PID = 'host';
const INTRO_MS = 5000;
const BUZZ_ANSWER_MS = 10000;

function shuffle(a) {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function newGame(hostName) {
  return {
    code: randomCode(),
    mode: 'classic',
    source: 'playlist', // 'playlist' ou 'search'
    searchQueries: [],
    hostPlays: true,
    settings: { rounds: 10, durationSec: 30, start: 'random', turnsPerPlayer: 2 },
    players: { [HOST_PID]: { pid: HOST_PID, name: hostName || 'Hôte', score: 0 } },
    order: [],
    phase: 'lobby',
    deck: [],
    sourceName: null,
    roundNo: 0,
    totalRounds: 0,
    round: null,
    deviceId: null,
    deviceName: null,
    deviceType: null,
  };
}

export function loadSavedGame() {
  try {
    const g = JSON.parse(localStorage.getItem(SAVE_KEY));
    return g && g.phase !== 'end' ? g : null;
  } catch {
    return null;
  }
}

export function clearSavedGame() {
  localStorage.removeItem(SAVE_KEY);
}

export function Host({ resume, hostName, onExit }) {
  const gameRef = useRef(resume || newGame(hostName));
  const [, setTick] = useState(0);
  const [netStatus, setNetStatus] = useState('Ouverture de la salle…');
  const [connected, setConnected] = useState(new Set());
  const [error, setError] = useState(null);
  const [newerVersion, setNewerVersion] = useState(false);
  const netRef = useRef(null);
  const timerRef = useRef(null);
  const musicTimerRef = useRef(null);
  const buzzTimerRef = useRef(null);
  const g = gameRef.current;
  if (g.phase === 'loading') g.phase = g.mode === 'turns' ? 'picking' : 'between';

  useWakeLock(true);

  // ---------- état partagé ----------
  const hostIsPlayer = () => g.hostPlays;
  const usesDeck = () => g.mode === 'classic' || g.mode === 'buzzer';

  const eligible = () => {
    const r = g.round;
    return Object.keys(g.players).filter(
      (pid) => pid !== r?.chooserId && (pid !== HOST_PID || hostIsPlayer()),
    );
  };

  const publicPlayers = (conns = netRef.current?.connected() || new Set()) =>
    Object.values(g.players)
      .filter((p) => p.pid !== HOST_PID || hostIsPlayer())
      .map((p) => ({
        pid: p.pid,
        name: p.name,
        score: p.score,
        connected: p.pid === HOST_PID || conns.has(p.pid),
        answered: g.phase === 'playing' && !!g.round?.answers[p.pid],
      }));

  const viewFor = (pid) => {
    const r = g.round;
    return {
      type: 'state',
      version: APP_VERSION,
      you: pid,
      code: g.code,
      phase: g.phase,
      mode: g.mode,
      source: g.source || 'playlist',
      players: publicPlayers(),
      roundNo: g.roundNo,
      totalRounds: g.totalRounds,
      chooserId: r?.chooserId || null,
      chooserName: r?.chooserId ? g.players[r.chooserId]?.name : null,
      remainingMs: g.phase === 'playing' && r ? Math.max(0, r.startedAt + r.durationMs - Date.now()) : null,
      buzzerId: r?.buzz?.pid || null,
      buzzerName: r?.buzz ? g.players[r.buzz.pid]?.name : null,
      blocked: r?.blocked === pid,
      buzzRemainingMs: g.phase === 'buzzed' && r?.buzz ? Math.max(0, r.buzz.deadline - Date.now()) : null,
      buzzN: r?.buzz?.n || 0,
      attempts: g.mode === 'buzzer' ? r?.attempts || [] : [],
      intro: !!r?.introMs,
      durationMs: r?.durationMs || g.settings.durationSec * 1000,
      myAnswer: r?.answers[pid] || null,
      profile: g.phase === 'lobby' || g.phase === 'end' ? loadProfiles()[profileKey(g.players[pid]?.name)] || null : null,
      leaderboard: g.phase === 'lobby' || g.phase === 'end' ? leaderboard(loadProfiles()) : null,
      reveal:
        (g.phase === 'reveal' || g.phase === 'end') && r?.grades
          ? { track: r.track, grades: r.grades, answers: r.answers, durationMs: r.durationMs, validated: r.validated }
          : null,
    };
  };

  const commit = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    } catch {
      // stockage plein : pas bloquant
    }
    netRef.current?.broadcast(viewFor);
    setConnected(netRef.current?.connected() || new Set());
    setTick((t) => t + 1);
  };

  // ---------- déroulement d'un morceau ----------
  const toReveal = () => {
    const r = g.round;
    if (!r || (g.phase !== 'playing' && g.phase !== 'buzzed')) return;
    clearTimeout(timerRef.current);
    clearTimeout(musicTimerRef.current);
    clearTimeout(buzzTimerRef.current);
    if (g.mode === 'buzzer') {
      // Seule la bonne réponse au buzzer est notée (l'hôte peut encore corriger).
      r.grades = r.grades || {};
    } else {
      r.grades = {};
      for (const pid of eligible()) r.grades[pid] = autoGrade(r.answers[pid], r.track);
    }
    r.validated = false;
    g.phase = 'reveal';
    // On remet la musique pour que tout le monde l'entende à la révélation.
    if (r.musicPaused) {
      r.musicPaused = false;
      sp.resume(g.deviceId);
    }
    commit();
  };

  // Mode Intro : coupe la musique après les premières secondes.
  const armIntro = () => {
    clearTimeout(musicTimerRef.current);
    const r = g.round;
    if (!r?.introMs || g.phase !== 'playing') return;
    const left = r.introMs - (Date.now() - r.startedAt);
    if (left <= 0) return;
    musicTimerRef.current = setTimeout(() => {
      if (g.round !== r || g.phase !== 'playing') return;
      r.musicPaused = true;
      sp.pause(g.deviceId);
    }, left);
  };

  // ---------- mode Buzzer ----------
  // Le premier qui buzze met en pause et écrit sa réponse sur son téléphone.
  // Correction automatique : bon si le titre ou un artiste est trouvé.
  // Raté : la musique reprend et il ne peut plus buzzer avant qu'un autre joueur ait buzzé.
  const onBuzz = (pid) => {
    const r = g.round;
    if (g.mode !== 'buzzer' || g.phase !== 'playing' || !r || r.blocked === pid || !g.players[pid]) return;
    if (!eligible().includes(pid)) return;
    clearTimeout(timerRef.current);
    clearTimeout(musicTimerRef.current);
    const now = Date.now();
    r.blocked = null; // quelqu'un d'autre a buzzé : le précédent peut retenter
    r.buzz = {
      pid,
      n: (r.buzz?.n || r.attempts.length) + 1,
      t: now - r.startedAt,
      remaining: Math.max(0, r.startedAt + r.durationMs - now),
      deadline: now + BUZZ_ANSWER_MS,
    };
    g.phase = 'buzzed';
    if (!r.musicPaused) {
      r.musicPaused = true;
      sp.pause(g.deviceId);
    }
    clearTimeout(buzzTimerRef.current);
    buzzTimerRef.current = setTimeout(() => onBuzzAnswer(pid, null), BUZZ_ANSWER_MS + 500);
    commit();
  };

  const onBuzzAnswer = (pid, ans) => {
    const r = g.round;
    if (g.phase !== 'buzzed' || r?.buzz?.pid !== pid) return;
    clearTimeout(buzzTimerRef.current);
    const answer = ans
      ? {
          title: String(ans.title || '').slice(0, 100),
          artists: String(ans.artists || '').slice(0, 150),
          year: String(ans.year || '').slice(0, 4),
          t: r.buzz.t,
        }
      : null;
    const grade = autoGrade(answer, r.track);
    const ok = grade.title || grade.main || grade.feats > 0;
    if (ok) {
      r.answers[pid] = answer;
      r.grades = { [pid]: grade };
      toReveal();
      return;
    }
    r.attempts.push({ pid, name: g.players[pid]?.name, answer, timeout: !ans });
    r.blocked = pid;
    const remaining = r.buzz.remaining;
    r.buzz = null;
    const others = eligible().filter((p) => p !== pid);
    if (others.length === 0 || remaining <= 0) {
      toReveal();
      return;
    }
    // On reprend le chrono et la musique là où ils en étaient.
    r.startedAt = Date.now() - (r.durationMs - remaining);
    g.phase = 'playing';
    const elapsed = r.durationMs - remaining;
    if (!r.introMs || elapsed < r.introMs) {
      r.musicPaused = false;
      sp.resume(g.deviceId);
    }
    commit();
    armTimer();
    armIntro();
  };

  const armTimer = () => {
    clearTimeout(timerRef.current);
    const r = g.round;
    if (g.phase !== 'playing' || !r) return;
    timerRef.current = setTimeout(toReveal, Math.max(0, r.startedAt + r.durationMs - Date.now()));
  };

  const ensureDevice = async () => {
    if (g.deviceId) return g.deviceId;
    const d = defaultDevice(await sp.devices());
    if (!d) throw new Error('Choisis où sort le son avant de lancer (rubrique « Où sort le son ? »).');
    setDevice(g, d);
    return d.id;
  };

  // Change d'appareil. Si un morceau est en cours, il continue sur le nouvel appareil.
  const chooseDevice = async (d) => {
    if (d.id !== g.deviceId && ['playing', 'buzzed', 'reveal'].includes(g.phase)) {
      await sp.transfer(d.id, g.phase !== 'buzzed' && !g.round?.musicPaused);
    }
    setDevice(g, d);
    setError(null);
    commit();
  };

  const playTrack = async (track) => {
    const durationMs = g.settings.durationSec * 1000;
    let position = 0;
    if (g.settings.start === 'random' && track.durationMs > durationMs + 30000) {
      const min = track.durationMs * 0.2;
      const max = Math.min(track.durationMs * 0.5, track.durationMs - durationMs - 5000);
      position = Math.floor(min + Math.random() * Math.max(0, max - min));
    }
    const deviceId = await ensureDevice();
    try {
      await sp.play(track.uri, deviceId, position);
    } catch (e) {
      if (e.status === 404) {
        // L'appareil s'est endormi : on le cherche à nouveau, sans jamais basculer sur un autre.
        const again = findDevice(await sp.devices(), chosenDevice(g));
        if (!again)
          throw new Error(`« ${g.deviceName} » ne répond plus. Ouvre Spotify dessus et lance un morceau, ou choisis un autre appareil.`);
        setDevice(g, again);
        await sp.play(track.uri, again.id, position);
      } else throw e;
    }
    return durationMs;
  };

  const startRound = async (track, chooserId = null) => {
    setError(null);
    try {
      g.phase = 'loading';
      commit();
      const durationMs = await playTrack(track);
      g.round = {
        track,
        chooserId,
        startedAt: Date.now(),
        durationMs,
        answers: {},
        grades: null,
        validated: false,
        introMs: g.settings.start === 'intro' ? INTRO_MS : 0,
        musicPaused: false,
        attempts: [],
        blocked: null,
        buzz: null,
      };
      g.phase = 'playing';
      commit();
      armTimer();
      armIntro();
    } catch (e) {
      setError(e.message);
      g.phase = g.mode === 'turns' ? 'picking' : 'between';
      commit();
    }
  };

  const nextRound = async () => {
    if (g.roundNo >= g.totalRounds) {
      recordGame();
      g.phase = 'end';
      commit();
      sp.pause(g.deviceId);
      clearSavedGame();
      return;
    }
    g.roundNo += 1;
    if (usesDeck()) {
      const track = g.deck[(g.roundNo - 1) % g.deck.length];
      await startRound(track);
    } else {
      const chooserId = g.order[(g.roundNo - 1) % g.order.length];
      g.round = { track: null, chooserId, answers: {}, grades: null };
      g.phase = 'picking';
      sp.pause(g.deviceId);
      commit();
    }
  };

  const retryRound = async (skip) => {
    const i = (g.roundNo - 1) % g.deck.length;
    // Passer : on envoie ce morceau en fin de paquet sans compter de manche.
    if (skip) g.deck.push(g.deck.splice(i, 1)[0]);
    await startRound(g.deck[i]);
  };

  // Fin de partie : on met à jour les profils (une seule fois par partie).
  const recordGame = () => {
    if (g.recorded) return;
    g.recorded = true;
    const playing = Object.values(g.players).filter(
      (p) => (p.pid !== HOST_PID || hostIsPlayer()) && (g.stats?.[p.pid] || g.mode === 'buzzer'),
    );
    saveProfiles(applyGame(loadProfiles(), playing.map((p) => ({ name: p.name, score: p.score, ...(g.stats?.[p.pid] || {}) }))));
  };

  const validate = () => {
    const r = g.round;
    if (!r || r.validated) return;
    g.stats = g.stats || {};
    for (const [pid, grade] of Object.entries(r.grades)) {
      if (g.players[pid]) g.players[pid].score += computePoints(grade, r.durationMs).total;
      const st = (g.stats[pid] = g.stats[pid] || { titles: 0, artists: 0, rounds: 0 });
      st.rounds += 1;
      if (grade.title) st.titles += 1;
      if (grade.main) st.artists += 1;
    }
    r.validated = true;
    commit();
  };

  const startGame = async () => {
    setError(null);
    for (const p of Object.values(g.players)) p.score = 0;
    g.stats = {};
    g.recorded = false;
    const conns = netRef.current?.connected() || new Set();
    if (usesDeck()) {
      if (!g.deck.length)
        return setError(g.source === 'search' ? "Ajoute d'abord une recherche au tirage." : "Choisis d'abord une playlist.");
      g.deck = shuffle(g.deck);
      g.totalRounds = Math.min(g.settings.rounds, g.deck.length);
    } else {
      g.order = shuffle(
        Object.keys(g.players).filter((pid) => (pid === HOST_PID ? g.hostPlays : conns.has(pid))),
      );
      if (g.order.length < 2) return setError('Il faut au moins 2 joueurs pour « Chacun son tour ».');
      if (g.source === 'playlist' && !g.deck.length) return setError("Choisis d'abord une playlist, ou passe en « Recherche Spotify ».");
      g.totalRounds = g.order.length * g.settings.turnsPerPlayer;
    }
    try {
      await ensureDevice();
    } catch (e) {
      return setError(e.message);
    }
    g.roundNo = 0;
    await nextRound();
  };

  // Recherche pour « Chacun son tour » : dans la playlist choisie ou dans tout Spotify.
  const searchForTurn = async (q) => {
    if ((g.source || 'playlist') !== 'playlist') return sp.searchTracks(q);
    if (q === RANDOM_QUERY) return shuffle(g.deck).slice(0, 10);
    const words = normalize(q).split(' ').filter(Boolean);
    return g.deck
      .filter((t) => {
        const hay = normalize(`${t.title} ${t.artists.join(' ')}`);
        return words.every((w) => hay.includes(w));
      })
      .slice(0, 20);
  };

  // ---------- messages des joueurs ----------
  const onMessage = async (pid, msg) => {
    const r = g.round;
    switch (msg.type) {
      case 'hello': {
        if (msg.version && msg.version !== 'dev' && APP_VERSION !== 'dev' && +msg.version > +APP_VERSION) setNewerVersion(true);
        const name = String(msg.name || 'Joueur').slice(0, 20);
        if (!g.players[pid]) {
          g.players[pid] = { pid, name, score: 0 };
          if (g.mode === 'turns' && g.phase !== 'lobby' && !g.order.includes(pid)) g.order.push(pid);
        } else g.players[pid].name = name;
        commit();
        break;
      }
      case 'answer':
        if (g.phase !== 'playing' || !r || r.answers[pid] || pid === r.chooserId || !g.players[pid]) return;
        r.answers[pid] = {
          title: String(msg.title || '').slice(0, 100),
          artists: String(msg.artists || '').slice(0, 150),
          year: String(msg.year || '').slice(0, 4),
          t: Date.now() - r.startedAt,
        };
        commit();
        maybeEarlyReveal();
        break;
      case 'buzz':
        onBuzz(pid);
        break;
      case 'buzzAnswer':
        onBuzzAnswer(pid, msg);
        break;
      case 'search':
        if (g.phase !== 'picking' || r?.chooserId !== pid) return;
        try {
          const items = await searchForTurn(String(msg.q).slice(0, 100));
          netRef.current.send(pid, { type: 'searchResults', id: msg.id, items });
        } catch (e) {
          netRef.current.send(pid, { type: 'searchResults', id: msg.id, error: e.message });
        }
        break;
      case 'pick':
        if (g.phase !== 'picking' || r?.chooserId !== pid || !msg.track?.uri?.startsWith('spotify:track:')) return;
        await startRound(msg.track, pid);
        break;
      default:
    }
  };

  const maybeEarlyReveal = () => {
    const conns = netRef.current?.connected() || new Set();
    const waiting = eligible().filter((pid) => (pid === HOST_PID || conns.has(pid)) && !g.round.answers[pid]);
    if (waiting.length === 0) setTimeout(toReveal, 800);
  };

  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    const net = createHost(g.code, {
      onMessage: (pid, msg) => onMessageRef.current(pid, msg),
      onPlayerLeft: () => commit(),
      onStatus: setNetStatus,
      onReady: () => commit(),
      // Code déjà pris par une autre salle : une nouvelle partie en prend un autre.
      onIdTaken: () => {
        if (resume) return null;
        g.code = randomCode();
        return g.code;
      },
    });
    netRef.current = net;
    if (g.phase === 'playing') {
      armTimer();
      armIntro();
    }
    const heartbeat = setInterval(() => commit(), 5000);
    return () => {
      clearInterval(heartbeat);
      clearTimeout(timerRef.current);
      netRef.current?.destroy();
    };
  }, []);

  useOnWake(() => netRef.current?.wake());

  // ---------- rendu ----------
  const joinUrl = `${location.origin}${import.meta.env.BASE_URL}?salle=${g.code}`;
  const players = publicPlayers(connected);
  const r = g.round;

  const quit = () => {
    if (!confirm('Quitter la partie ? Les joueurs seront déconnectés.')) return;
    sp.pause(g.deviceId);
    clearSavedGame();
    onExit();
  };

  return (
    <div class="screen">
      <header class="bar">
        <div>
          Salle <b class="code">{g.code}</b>
          {g.phase !== 'lobby' && g.totalRounds > 0 && (
            <span class="muted">
              {' '}
              · morceau {g.roundNo}/{g.totalRounds}
            </span>
          )}
        </div>
        <div class="row-buttons">
          <RefreshButton />
          <button class="btn small ghost" onClick={quit}>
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
          (la partie reprend où elle en était via « Reprendre la partie »)
        </p>
      )}
      {error && <p class="error">{error}</p>}

      {g.phase === 'lobby' && <Lobby g={g} players={players} joinUrl={joinUrl} commit={commit} onStart={startGame} setError={setError} chooseDevice={chooseDevice} />}

      {g.phase !== 'lobby' && g.phase !== 'end' && <DeviceBar g={g} chooseDevice={chooseDevice} />}

      {g.phase === 'loading' && <div class="card center">Lancement du morceau…</div>}

      {g.phase === 'between' && (
        <div class="card center">
          <p>Le morceau n'a pas pu être lancé.</p>
          <div class="row-buttons">
            <button class="btn primary" onClick={() => retryRound(false)}>
              Réessayer
            </button>
            <button class="btn" onClick={() => retryRound(true)}>
              Passer ce morceau
            </button>
          </div>
        </div>
      )}

      {g.phase === 'picking' && r && (
        <>
          {r.chooserId === HOST_PID ? (
            <SearchPicker onSearch={searchForTurn} onPick={(t) => startRound(t, HOST_PID)} randomButton={g.source === 'playlist'} />
          ) : (
            <div class="card center">
              <p class="big">🎧 {g.players[r.chooserId]?.name} choisit un morceau…</p>
              <HostPicksInstead onSearch={searchForTurn} randomButton={g.source === 'playlist'} onPick={(t) => startRound(t, r.chooserId)} />
            </div>
          )}
        </>
      )}

      {g.phase === 'playing' && r && (
        <>
          <Countdown endsAt={r.startedAt + r.durationMs} durationMs={r.durationMs} />
          {r.introMs > 0 && <p class="muted small center">Mode Intro : la musique s'arrête après {r.introMs / 1000} s.</p>}
          {g.mode === 'buzzer' && <BuzzAttempts attempts={r.attempts} />}
          {g.mode === 'buzzer' && hostIsPlayer() && r.blocked !== HOST_PID ? (
            <button class="buzzer" onPointerDown={() => onBuzz(HOST_PID)}>
              BUZZ
            </button>
          ) : g.mode === 'buzzer' && hostIsPlayer() ? (
            <div class="card center">
              <p class="big">❌ Raté !</p>
              <p class="muted">Tu pourras rebuzzer dès qu'un autre joueur aura buzzé.</p>
            </div>
          ) : hostIsPlayer() && r.chooserId !== HOST_PID ? (
            <AnswerForm
              sent={r.answers[HOST_PID]}
              onSubmit={(a) => {
                if (g.phase !== 'playing' || r.answers[HOST_PID]) return;
                r.answers[HOST_PID] = { ...a, t: Date.now() - r.startedAt };
                commit();
                maybeEarlyReveal();
              }}
            />
          ) : (
            <div class="card">
              <TrackCard track={r.track} />
            </div>
          )}
          <div class="row-buttons">
            <button class="btn" onClick={toReveal}>
              Révéler maintenant
            </button>
          </div>
        </>
      )}

      {g.phase === 'buzzed' && r?.buzz && (
        <>
          <Countdown endsAt={r.buzz.deadline} durationMs={BUZZ_ANSWER_MS} />
          {r.buzz.pid === HOST_PID ? (
            <>
              <p class="buzzed-name center">🎤 À toi !</p>
              <AnswerForm key={r.buzz.n} submitLabel="Envoyer ma réponse" onSubmit={(a) => onBuzzAnswer(HOST_PID, a)} />
            </>
          ) : (
            <div class="card center">
              <p class="buzzed-name">🔔 {g.players[r.buzz.pid]?.name}</p>
              <p class="muted">a buzzé ! Réponse en cours d'écriture…</p>
              {!hostIsPlayer() && <TrackCard track={r.track} />}
            </div>
          )}
          <BuzzAttempts attempts={r.attempts} />
        </>
      )}

      {(g.phase === 'reveal' || g.phase === 'end') && r?.grades && (
        <>
          <div class="card">
            <TrackCard track={r.track} />
            {r.chooserId && <p class="muted small">Choisi par {g.players[r.chooserId]?.name}</p>}
          </div>
          {g.phase === 'reveal' && !r.validated && <GradeEditor g={g} commit={commit} onValidate={validate} />}
          {g.phase === 'reveal' && r.validated && (
            <>
              <RoundResults reveal={{ ...r }} players={players} me={HOST_PID} />
              <button class="btn primary" onClick={nextRound}>
                {g.roundNo >= g.totalRounds ? 'Voir le classement final 🏆' : 'Morceau suivant ▶'}
              </button>
            </>
          )}
        </>
      )}

      {g.phase === 'end' && (
        <>
          <h2 class="center">🏆 Partie terminée</h2>
          <Scoreboard players={players} me={HOST_PID} title="Classement final" />
          <Leaderboard rows={leaderboard(loadProfiles())} highlight={players.map((p) => profileKey(p.name))} />
          <button
            class="btn primary"
            onClick={() => {
              for (const p of Object.values(g.players)) p.score = 0;
              g.phase = 'lobby';
              g.round = null;
              g.roundNo = 0;
              commit();
            }}
          >
            Rejouer avec les mêmes joueurs
          </button>
        </>
      )}

      {g.phase !== 'lobby' && g.phase !== 'end' && <Scoreboard players={players} me={HOST_PID} />}
    </div>
  );
}

function HostPicksInstead({ onPick, onSearch, randomButton }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button class="btn small ghost" onClick={() => setOpen(true)}>
        Choisir à sa place
      </button>
    );
  return <SearchPicker onSearch={onSearch} onPick={onPick} randomButton={randomButton} />;
}

const cycleYear = (y) => (y === 'exact' ? 'close' : y === 'close' ? null : 'exact');

function GradeChips({ grade, durationMs, onChange }) {
  const pts = computePoints(grade, durationMs);
  return (
    <div class="chips">
      <button class={`chip ${grade.title ? 'on' : ''}`} onClick={() => onChange({ title: !grade.title })}>
        Titre {grade.title ? '✓' : '✗'}
      </button>
      <button class={`chip ${grade.main ? 'on' : ''}`} onClick={() => onChange({ main: !grade.main })}>
        Artiste {grade.main ? '✓' : '✗'}
      </button>
      {grade.featsTotal > 0 && (
        <button class={`chip ${grade.feats ? 'on' : ''}`} onClick={() => onChange({ feats: (grade.feats + 1) % (grade.featsTotal + 1) })}>
          Feat {grade.feats}/{grade.featsTotal}
        </button>
      )}
      <button class={`chip ${grade.year ? 'on' : ''}`} onClick={() => onChange({ year: cycleYear(grade.year) })}>
        Année {grade.year === 'exact' ? '✓' : grade.year === 'close' ? '±2' : '✗'}
      </button>
      {pts.detail.speed > 0 && <span class="chip on">⚡ +{pts.detail.speed}</span>}
    </div>
  );
}

function GradeEditor({ g, commit, onValidate }) {
  const r = g.round;
  const rows = Object.keys(r.grades);
  const set = (pid, patch) => {
    r.grades[pid] = { ...r.grades[pid], ...patch };
    commit();
  };
  return (
    <div class="card">
      <h3>Vérifie les réponses</h3>
      <p class="muted small">Touche un élément pour le corriger, puis valide.</p>
      {rows.map((pid) => {
        const grade = r.grades[pid];
        const ans = r.answers[pid];
        const pts = computePoints(grade, r.durationMs);
        return (
          <div class="grade" key={pid}>
            <div class="grade-head">
              <b>{g.players[pid]?.name}</b>
              <span class="score">+{pts.total}</span>
            </div>
            <div class="muted small">
              {ans ? (
                <>
                  « {ans.title || '—'} » · {ans.artists || '—'} · {ans.year || '—'} · {(ans.t / 1000).toFixed(1)} s
                </>
              ) : (
                'pas de réponse'
              )}
            </div>
            <GradeChips grade={grade} durationMs={r.durationMs} onChange={(patch) => set(pid, patch)} />
          </div>
        );
      })}
      {rows.length === 0 && <p class="muted">Personne ne devait répondre.</p>}
      <button class="btn primary" onClick={onValidate}>
        Valider les points
      </button>
    </div>
  );
}

const chosenDevice = (g) => ({ id: g.deviceId, name: g.deviceName, type: g.deviceType });

function setDevice(g, d) {
  g.deviceId = d.id;
  g.deviceName = d.name;
  g.deviceType = d.type;
}

// Pendant la partie : une ligne qui dit où sort le son, et la liste pour changer.
function DeviceBar({ g, chooseDevice }) {
  const [open, setOpen] = useState(false);
  const shown = open || g.phase === 'between';
  return (
    <div class="card device-bar">
      <div class="row">
        <span>
          Son : {deviceKind(g.deviceType).icon} <b>{g.deviceName || 'pas choisi'}</b>
        </span>
        {g.phase !== 'between' && (
          <button class="btn small ghost" onClick={() => setOpen(!open)}>
            {open ? 'Fermer' : 'Changer'}
          </button>
        )}
      </div>
      {shown && <DevicePicker g={g} chooseDevice={chooseDevice} onChosen={() => setOpen(false)} />}
    </div>
  );
}

function DevicePicker({ g, chooseDevice, onChosen }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const run = async (fn) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };
  const refresh = () =>
    run(async () => {
      const found = await sp.devices();
      setList(found);
      const auto = !g.deviceId && defaultDevice(found);
      if (auto) await chooseDevice(auto);
    });
  const choose = (d) =>
    run(async () => {
      await chooseDevice(d);
      onChosen?.();
    });

  // La liste se met à jour toute seule, aussi en revenant de l'appli Spotify.
  useEffect(() => {
    refresh();
  }, []);
  useOnWake(refresh);

  const current = list && findDevice(list, chosenDevice(g));
  const phoneMissing = list && !list.some((d) => deviceKind(d.type).label === 'Téléphone');
  return (
    <div class="devices">
      {!list && busy && <p class="muted small">Recherche des appareils…</p>}
      {err && <p class="error">{err}</p>}
      {list?.map((d) => {
        const kind = deviceKind(d.type);
        const on = d === current;
        return (
          <button key={d.id || d.name} class={`result ${on ? 'on' : ''}`} aria-pressed={on} disabled={busy || !isUsable(d)} onClick={() => choose(d)}>
            <span class="device-icon">{kind.icon}</span>
            <span class="device-name">
              <b>{d.name}</b>
              <span class="muted small">{isUsable(d) ? kind.label : `${kind.label} · impossible à piloter depuis le jeu`}</span>
            </span>
            {on && <span class="device-on">✓ Le son sort ici</span>}
          </button>
        );
      })}
      {list && g.deviceId && !current && (
        <p class="status">« {g.deviceName} » n'est plus visible. Ouvre Spotify dessus, ou choisis un autre appareil.</p>
      )}
      {list && !g.deviceId && list.length > 0 && <p class="status">Touche l'appareil qui doit jouer la musique.</p>}
      {phoneMissing && (
        <p class="muted small">
          Ton téléphone n'est pas dans la liste ? Ouvre Spotify, lance un morceau sur le téléphone, puis reviens ici.
        </p>
      )}
      <div class="row-buttons">
        <a class="btn small" href="spotify:">
          Ouvrir Spotify
        </a>
        <button class="btn small ghost" onClick={refresh} disabled={busy}>
          {busy ? '…' : 'Actualiser la liste'}
        </button>
      </div>
      {deviceKind(g.deviceType).label === 'Téléphone' && (
        <p class="muted small">
          Le son sort quand même d'une enceinte ? Ton téléphone y est relié en Bluetooth ou AirPlay : coupe cette liaison dans les réglages du téléphone.
        </p>
      )}
    </div>
  );
}

function SourcePicker({ g, commit, setError }) {
  const [playlists, setPlaylists] = useState(null);
  const [userId, setUserId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');

  const open = async () => {
    setBusy(true);
    try {
      const [meData, pls] = await Promise.all([sp.me(), sp.myPlaylists()]);
      setUserId(meData.id);
      setPlaylists(pls);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  const load = async (name, loader) => {
    setBusy(true);
    setError(null);
    try {
      const tracks = await loader();
      if (!tracks.length) throw new Error('Aucun morceau lisible dans cette source.');
      g.deck = tracks;
      g.sourceName = `${name} (${tracks.length} morceaux)`;
      setPlaylists(null);
      commit();
    } catch (e) {
      setError(
        e.status === 403 || e.status === 404
          ? "Spotify refuse de lire cette playlist (les applis perso ne peuvent lire que tes propres playlists). Copie-la dans tes playlists et réessaie."
          : e.message,
      );
    }
    setBusy(false);
  };

  const sorted = useMemo(
    () => (playlists ? [...playlists].sort((a, b) => (b.owner?.id === userId) - (a.owner?.id === userId)) : null),
    [playlists, userId],
  );

  return (
    <div>
      <div class="small">
        Musique : <b>{g.sourceName || 'pas encore choisie'}</b>
      </div>
      {!playlists && (
        <button class="btn" onClick={open} disabled={busy}>
          {busy ? 'Chargement…' : g.sourceName ? 'Changer de playlist' : 'Choisir une playlist'}
        </button>
      )}
      {sorted && (
        <div class="list">
          <button class="result" onClick={() => load('Titres likés', () => sp.likedTracks())}>
            ❤️ Titres likés
          </button>
          {sorted.map((p) => (
            <button class="result" key={p.id} onClick={() => load(p.name, () => sp.playlistTracks(p.id))}>
              {p.images?.[0]?.url && <img src={p.images[0].url} alt="" />}
              <div>
                <div>{p.name}</div>
                <div class="muted small">{p.owner?.id === userId ? 'à toi' : `de ${p.owner?.display_name || '?'}`}</div>
              </div>
            </button>
          ))}
          <form
            class="search"
            onSubmit={(e) => {
              e.preventDefault();
              const id = sp.parsePlaylistId(link);
              if (!id) return setError('Lien de playlist non reconnu.');
              load('Playlist', () => sp.playlistTracks(id));
            }}
          >
            <input value={link} onInput={(e) => setLink(e.currentTarget.value)} placeholder="ou colle un lien de playlist Spotify" />
            <button class="btn">OK</button>
          </form>
          <button class="btn small ghost" onClick={() => setPlaylists(null)}>
            Fermer
          </button>
        </div>
      )}
    </div>
  );
}

function Lobby({ g, players, joinUrl, commit, onStart, setError, chooseDevice }) {
  const [qr, setQr] = useState(null);
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    QRCode.toDataURL(joinUrl, { margin: 1, width: 360 }).then(setQr);
  }, [joinUrl]);
  const s = g.settings;
  const setS = (patch) => {
    Object.assign(s, patch);
    commit();
  };
  const others = players.filter((p) => p.pid !== 'host');
  return (
    <>
      <div class="card center">
        <p>Tes amis scannent ce QR code ou vont sur le site avec le code :</p>
        <div class="code big">{g.code}</div>
        {qr && <img class="qr" src={qr} alt="QR code pour rejoindre" />}
        <p class="muted small">{joinUrl}</p>
      </div>

      <div class="card">
        <h3>Joueurs ({players.length})</h3>
        {players.map((p) => (
          <div class="row" key={p.pid}>
            <span>
              {p.connected ? '🟢' : '⚪'} {p.name}
            </span>
            {p.pid !== 'host' && (
              <button
                class="btn small ghost"
                onClick={() => {
                  delete g.players[p.pid];
                  commit();
                }}
              >
                Retirer
              </button>
            )}
          </div>
        ))}
        {others.length === 0 && <p class="muted small">En attente des joueurs…</p>}
        <label class="check">
          <input type="checkbox" checked={g.hostPlays} onChange={(e) => ((g.hostPlays = e.currentTarget.checked), commit())} />
          Je joue aussi depuis ce téléphone
        </label>
      </div>

      <div class="card">
        <h3>Mode de jeu</h3>
        <div class="chips">
          <button class={`chip ${g.mode === 'classic' ? 'on' : ''}`} onClick={() => ((g.mode = 'classic'), commit())}>
            🎲 Classique
          </button>
          <button class={`chip ${g.mode === 'turns' ? 'on' : ''}`} onClick={() => ((g.mode = 'turns'), commit())}>
            🔁 Chacun son tour
          </button>
          <button class={`chip ${g.mode === 'buzzer' ? 'on' : ''}`} onClick={() => ((g.mode = 'buzzer'), commit())}>
            🔔 Buzzer
          </button>
        </div>
        <p class="muted small">
          {g.mode === 'buzzer'
            ? 'Le premier qui buzze coupe la musique et écrit sa réponse (10 s). Bon titre ou bon artiste : il gagne les points. Raté : la musique reprend et il ne peut plus buzzer avant qu’un autre joueur ait buzzé.'
            : g.mode === 'turns'
              ? 'Chaque joueur choisit à son tour un morceau que les autres doivent deviner.'
              : 'Les morceaux sont tirés au hasard.'}
        </p>
        {g.mode !== 'turns' ? (
          <label class="inline">
            Nombre de morceaux
            <select value={s.rounds} onChange={(e) => setS({ rounds: +e.currentTarget.value })}>
              {[5, 10, 15, 20, 30].map((n) => (
                <option value={n}>{n}</option>
              ))}
            </select>
          </label>
        ) : (
          <label class="inline">
            Tours par joueur
            <select value={s.turnsPerPlayer} onChange={(e) => setS({ turnsPerPlayer: +e.currentTarget.value })}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option value={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <label class="inline">
          Temps pour répondre
          <select value={s.durationSec} onChange={(e) => setS({ durationSec: +e.currentTarget.value })}>
            {[15, 20, 30, 45, 60].map((n) => (
              <option value={n}>{n} s</option>
            ))}
          </select>
        </label>
        <label class="inline">
          Départ du morceau
          <select value={s.start} onChange={(e) => setS({ start: e.currentTarget.value })}>
            <option value="random">au hasard dans le morceau</option>
            <option value="begin">au début</option>
            <option value="intro">Intro : 5 premières secondes</option>
          </select>
        </label>
      </div>

      <div class="card">
        <h3>Musique</h3>
        <div class="chips">
          <button
            class={`chip ${(g.source || 'playlist') === 'playlist' ? 'on' : ''}`}
            onClick={() => g.source !== 'playlist' && ((g.source = 'playlist'), (g.deck = []), (g.sourceName = null), (g.searchQueries = []), commit())}
          >
            📂 Mes playlists
          </button>
          <button
            class={`chip ${g.source === 'search' ? 'on' : ''}`}
            onClick={() => g.source !== 'search' && ((g.source = 'search'), (g.deck = []), (g.sourceName = null), (g.searchQueries = []), commit())}
          >
            🔎 Recherche Spotify
          </button>
        </div>
        {(g.source || 'playlist') === 'playlist' ? (
          <>
            {g.mode === 'turns' && <p class="muted small">Chaque joueur choisit son morceau parmi ceux de cette playlist.</p>}
            <SourcePicker g={g} commit={commit} setError={setError} />
          </>
        ) : g.mode === 'turns' ? (
          <p class="muted small">Chaque joueur cherche son morceau dans tout Spotify.</p>
        ) : (
          <SearchPool g={g} commit={commit} setError={setError} />
        )}
      </div>

      <div class="card">
        <h3>Où sort le son ?</h3>
        <DevicePicker g={g} chooseDevice={chooseDevice} />
      </div>

      <ProfilesManager commit={commit} highlight={players.map((p) => profileKey(p.name))} />

      <button
        class="btn primary big"
        disabled={starting || !g.deviceId}
        onClick={async () => {
          setStarting(true);
          await onStart();
          setStarting(false);
        }}
      >
        {starting ? 'Lancement…' : 'Lancer la partie ▶'}
      </button>
      <p class="muted small center">{g.deviceId ? `Le son sortira de : ${deviceKind(g.deviceType).icon} ${g.deviceName}` : "Choisis d'abord où sort le son, juste au-dessus."}</p>
    </>
  );
}

function ProfilesManager({ commit, highlight }) {
  const [edit, setEdit] = useState(false);
  const [mergeFrom, setMergeFrom] = useState(null);
  const [msg, setMsg] = useState(null);
  const profiles = loadProfiles();
  const rows = leaderboard(profiles);
  const update = (next) => {
    saveProfiles(next);
    commit();
  };
  return (
    <>
      <Leaderboard rows={rows} highlight={highlight} />
      <div class="card">
        <div class="row-buttons wrap">
          <button class="btn small ghost" onClick={() => (setEdit(!edit), setMergeFrom(null))}>
            {edit ? 'Terminer' : 'Gérer les profils'}
          </button>
          <button class="btn small ghost" onClick={exportProfiles} disabled={!rows.length}>
            Sauvegarder (fichier)
          </button>
          <label class="btn small ghost file">
            Restaurer
            <input
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0];
                if (!f || !confirm('Remplacer tous les profils par ceux du fichier ?')) return;
                try {
                  await importProfiles(f);
                  setMsg('Profils restaurés.');
                  commit();
                } catch (ex) {
                  setMsg(ex.message);
                }
              }}
            />
          </label>
        </div>
        {msg && <p class="muted small">{msg}</p>}
        {edit && (
          <>
            <p class="muted small">
              {mergeFrom
                ? `Fusionner « ${profiles[mergeFrom]?.name} » dans quel profil ?`
                : "Quelqu'un a joué sous deux prénoms ? Fusionne ses profils. Le profil gardé est celui dans lequel on fusionne."}
            </p>
            {rows.map((p) => (
              <div class="row" key={p.key}>
                <span>{p.name}</span>
                <span class="row-buttons">
                  {mergeFrom ? (
                    mergeFrom !== p.key && (
                      <button
                        class="btn small"
                        onClick={() => {
                          update(mergeProfiles(profiles, mergeFrom, p.key));
                          setMergeFrom(null);
                        }}
                      >
                        Dans celui-ci
                      </button>
                    )
                  ) : (
                    <>
                      <button class="btn small ghost" onClick={() => setMergeFrom(p.key)}>
                        Fusionner
                      </button>
                      <button
                        class="btn small ghost"
                        onClick={() => {
                          if (!confirm(`Supprimer le profil de ${p.name} ?`)) return;
                          const next = { ...profiles };
                          delete next[p.key];
                          update(next);
                        }}
                      >
                        Supprimer
                      </button>
                    </>
                  )}
                </span>
              </div>
            ))}
            {mergeFrom && (
              <button class="btn small ghost" onClick={() => setMergeFrom(null)}>
                Annuler
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020];

// Tirage au hasard parmi les résultats d'une ou plusieurs recherches Spotify.
function SearchPool({ g, commit, setError }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const queries = g.searchQueries || [];
  const add = async (e) => {
    e?.preventDefault();
    const query = q.trim();
    if (!query) return;
    setBusy(true);
    setError(null);
    try {
      const found = await sp.searchMany(query);
      if (!found.length) throw new Error(`Aucun morceau trouvé pour « ${query} ».`);
      const ids = new Set(g.deck.map((t) => t.id));
      const fresh = found.filter((t) => !ids.has(t.id));
      g.deck = [...g.deck, ...fresh];
      g.searchQueries = [...queries, { q: query, count: fresh.length }];
      g.sourceName = `Recherche Spotify (${g.deck.length} morceaux)`;
      setQ('');
      commit();
    } catch (ex) {
      setError(ex.message);
    }
    setBusy(false);
  };
  const addFilter = (f) => setQ((cur) => `${cur.replace(/\s*year:\S+/g, '')} ${f}`.trim());
  return (
    <div class="pool">
      <p class="muted small">
        Tape un artiste, un style ou une époque : les morceaux sont tirés au hasard parmi les résultats (jusqu'à 100 par recherche). Tu peux en ajouter plusieurs.
      </p>
      <form class="search" onSubmit={add}>
        <input value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="ex : Daft Punk, rap français, disco…" autocomplete="off" />
        <button class="btn" disabled={busy || !q.trim()}>
          {busy ? '…' : 'Ajouter'}
        </button>
      </form>
      <div class="chips">
        {DECADES.map((d) => (
          <button class="chip" key={d} onClick={() => addFilter(`year:${d}-${d + 9}`)}>
            Années {String(d).slice(2)}
          </button>
        ))}
      </div>
      {queries.length > 0 && (
        <div class="small">
          <b>{g.deck.length} morceaux</b> dans le tirage :{' '}
          {queries.map((x) => `« ${x.q} » (${x.count})`).join(', ')}{' '}
          <button
            class="btn small ghost"
            onClick={() => {
              g.deck = [];
              g.searchQueries = [];
              g.sourceName = null;
              commit();
            }}
          >
            Vider
          </button>
        </div>
      )}
    </div>
  );
}
