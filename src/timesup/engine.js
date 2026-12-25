// Règles de Time's Up : fonctions sans affichage ni réseau, donc testables.
// L'état `g` vit sur le téléphone de l'hôte.

import { THEMES } from './words.js';
import { cardId } from './library.js';

// Durée d'un tour, en secondes.
export const TURN_SEC = 45;
export const MIN_TURN = 10;
export const MAX_TURN = 300;
export const HOST_PID = 'host';
export const MIN_WORDS = 5;
export const MAX_WORDS = 200;
export const TEAMS = [
  { name: 'Rouges', color: '#ff6b6b' },
  { name: 'Bleus', color: '#5aa9ff' },
  { name: 'Verts', color: '#1ed760' },
  { name: 'Jaunes', color: '#ffd24a' },
];
export const ROUNDS = [
  { title: 'Autant de mots que tu veux', rule: 'Parle librement, sans dire un mot de la carte. Interdit de passer.' },
  { title: 'Un seul mot', rule: 'Un seul mot par carte. Tu peux passer.' },
  { title: 'Mime', rule: 'Plus un mot : mimes et bruitages seulement. Tu peux passer.' },
];

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newGame(code, hostName) {
  const g = {
    code,
    phase: 'lobby', // lobby, ready, turn, review, roundEnd, end
    settings: { duel: false, words: 40, turnSec: TURN_SEC, mime: true, custom: 'first', themes: Object.keys(THEMES) },
    players: {},
    teams: [{ members: [], next: 0 }, { members: [], next: 0 }],
  };
  addPlayer(g, HOST_PID, hostName || 'Hôte');
  return g;
}

// Entraînement : un seul téléphone, une seule équipe, toujours la même manche.
export function newTraining(name) {
  const g = newGame(null, name);
  g.settings.custom = 'mix';
  g.teams = [{ members: [HOST_PID], next: 0 }];
  g.trainingRound = 1;
  return g;
}

// Prépare le tour suivant. Les cartes déjà trouvées ne reviennent qu'une fois le paquet fini.
export function readyTraining(g, cards, rng = Math.random) {
  const ids = new Set(cards.map((c) => c.id));
  const left = (g.pile || []).filter((id) => ids.has(id));
  if (g.phase === 'lobby' || !left.length) startGame(g, cards, { rng });
  g.round = g.trainingRound;
  g.phase = 'ready';
}

// ---------- équipes ----------
export function addPlayer(g, pid, name, local = false) {
  const clean = String(name || '').trim().slice(0, 20) || 'Joueur';
  if (g.players[pid]) {
    g.players[pid].name = clean;
    return;
  }
  g.players[pid] = { pid, name: clean, local };
  // 1v1 déjà lancé : un nouveau venu regarde, il jouera à la partie suivante.
  if (g.settings.duel && g.phase !== 'lobby') return;
  joinSmallestTeam(g, pid);
  if (g.stats) g.stats[pid] = { found: 0, turns: 0, best: 0 };
}

function joinSmallestTeam(g, pid) {
  g.teams.reduce((a, b) => (b.members.length < a.members.length ? b : a)).members.push(pid);
}

export function backToLobby(g) {
  g.phase = 'lobby';
  const placed = new Set(g.teams.flatMap((t) => t.members));
  for (const pid of Object.keys(g.players)) if (!placed.has(pid)) joinSmallestTeam(g, pid);
}

// 1v1 : deux « équipes » d'un seul joueur, chacun fait deviner l'autre à son tour.
export function setDuel(g, duel) {
  g.settings.duel = duel;
  dealTeams(g, 2);
}

export function removePlayer(g, pid) {
  if (g.phase !== 'lobby' || pid === HOST_PID) return;
  delete g.players[pid];
  for (const t of g.teams) t.members = t.members.filter((p) => p !== pid);
  if (g.settings.duel) dealTeams(g, 2);
}

export function movePlayer(g, pid, teamIdx) {
  if (g.phase !== 'lobby' || g.settings.duel || !g.players[pid] || !g.teams[teamIdx]) return;
  for (const t of g.teams) t.members = t.members.filter((p) => p !== pid);
  g.teams[teamIdx].members.push(pid);
}

export function dealTeams(g, count = g.teams.length, order = Object.keys(g.players)) {
  g.teams = Array.from({ length: count }, () => ({ members: [], next: 0 }));
  order.forEach((pid, i) => g.teams[i % count].members.push(pid));
}

// ---------- choix des cartes ----------
export function basePool(themes) {
  const byId = new Map();
  for (const key of themes) for (const text of THEMES[key]?.words || []) byId.set(cardId(text), { id: cardId(text), text });
  return [...byId.values()];
}

// custom : 'first' (les cartes perso d'abord), 'mix', 'only' ou 'none'.
// Les cartes jamais jouées sur ce téléphone passent avant celles déjà vues.
export function availableCards({ themes, custom, customCards }) {
  const mine = custom === 'none' ? [] : customCards.map(({ id, text }) => ({ id, text, mine: true }));
  const ids = new Set(mine.map((c) => c.id));
  const base = custom === 'only' ? [] : basePool(themes).filter((c) => !ids.has(c.id));
  return [...mine, ...base];
}

export function pickCards(options, count, seen = {}, rng = Math.random) {
  const rank = (c) => (seen[c.id] ? 2 : options.custom === 'first' && !c.mine ? 1 : 0);
  return shuffle(availableCards(options), rng)
    .sort((a, b) => rank(a) - rank(b) || (seen[a.id] || 0) - (seen[b.id] || 0))
    .slice(0, count)
    .map(({ id, text }) => ({ id, text }));
}

// ---------- déroulement ----------
// Une partie sauvegardée avant ce réglage n'a pas de durée : 45 s.
export const turnSec = (g) => g.settings.turnSec || TURN_SEC;
export const roundCount = (g) => (g.settings.mime ? 3 : 2);
export const currentPid = (g) => {
  const t = g.teams[g.turnTeam];
  return t ? t.members[t.next % t.members.length] : null;
};

// Ceux qui devinent : les coéquipiers, ou l'adversaire en 1v1.
export function guessers(g) {
  const cur = currentPid(g);
  const from = g.settings.duel ? g.teams.flatMap((t) => t.members) : g.teams[g.turnTeam].members;
  return from.filter((pid) => pid !== cur);
}

export function startProblem(g, available) {
  if (g.settings.duel) {
    if (Object.keys(g.players).length !== 2) return 'Le 1v1 se joue à 2 joueurs exactement.';
  } else if (g.teams.some((t) => t.members.length < 2)) {
    return 'Il faut au moins 2 joueurs dans chaque équipe. À deux, choisis le mode 1v1.';
  }
  if (available < g.settings.words) return `Il n'y a que ${available} cartes avec ces réglages : baisse le nombre de mots ou ajoute des cartes.`;
  return null;
}

export function startGame(g, cards, { id, rng = Math.random } = {}) {
  g.id = id;
  g.cards = Object.fromEntries(cards.map((c) => [c.id, c.text]));
  g.pile = shuffle(Object.keys(g.cards), rng);
  g.round = 1;
  g.turnTeam = Math.floor(rng() * g.teams.length);
  for (const t of g.teams) {
    t.next = 0;
    t.scores = [0, 0, 0];
  }
  g.stats = Object.fromEntries(Object.keys(g.players).map((pid) => [pid, { found: 0, turns: 0, best: 0 }]));
  g.turn = null;
  g.lastTurn = null;
  g.takeover = false;
  g.recorded = false;
  g.phase = 'ready';
}

export function startTurn(g, now = Date.now()) {
  if (g.phase !== 'ready') return;
  g.turn = { endsAt: now + turnSec(g) * 1000, found: [] };
  g.phase = 'turn';
}

export function markFound(g, id) {
  // L'identifiant évite de valider deux cartes si on touche deux fois.
  if (g.phase !== 'turn' || g.pile[0] !== id) return;
  g.turn.found.push(g.pile.shift());
  if (!g.pile.length) endTurn(g);
}

export const canPass = (g) => g.round > 1 && g.pile.length > 1;

export function passCard(g, id) {
  if (g.phase !== 'turn' || g.pile[0] !== id || !canPass(g)) return;
  g.pile.push(g.pile.shift());
}

// Fin du temps (ou plus de cartes) : celui qui faisait deviner vérifie sa liste.
export function endTurn(g) {
  if (g.phase !== 'turn') return;
  const pending = g.pile[0] || null;
  g.turn.review = g.turn.found.map((id) => ({ id, ok: true }));
  if (pending) g.turn.review.push({ id: pending, ok: false, pending: true });
  g.phase = 'review';
}

export function toggleReview(g, id) {
  if (g.phase !== 'review') return;
  const row = g.turn.review.find((r) => r.id === id);
  if (row) row.ok = !row.ok;
}

export function validateTurn(g, rng = Math.random) {
  if (g.phase !== 'review') return;
  const pid = currentPid(g);
  const team = g.teams[g.turnTeam];
  const won = g.turn.review.filter((r) => r.ok).map((r) => r.id);
  const lost = g.turn.review.filter((r) => !r.ok).map((r) => r.id);
  g.pile = shuffle([...new Set([...g.pile, ...lost])].filter((id) => !won.includes(id)), rng);
  team.scores[g.round - 1] += won.length;
  const st = (g.stats[pid] = g.stats[pid] || { found: 0, turns: 0, best: 0 });
  st.found += won.length;
  st.turns += 1;
  st.best = Math.max(st.best, won.length);
  g.lastTurn = { name: g.players[pid].name, team: g.turnTeam, words: won.map((id) => g.cards[id]) };
  g.turn = null;
  g.takeover = false;
  team.next += 1;
  g.turnTeam = (g.turnTeam + 1) % g.teams.length;
  g.phase = g.pile.length ? 'ready' : g.round < roundCount(g) ? 'roundEnd' : 'end';
}

export function nextRound(g, rng = Math.random) {
  if (g.phase !== 'roundEnd') return;
  g.round += 1;
  g.pile = shuffle(Object.keys(g.cards), rng);
  g.lastTurn = null;
  g.phase = 'ready';
}

export function skipPlayer(g) {
  if (g.phase !== 'ready') return;
  g.teams[g.turnTeam].next += 1;
  g.takeover = false;
}

export const total = (team) => (team.scores || []).reduce((a, b) => a + b, 0);

export function winners(g) {
  const max = Math.max(...g.teams.map(total));
  return g.teams.map((_, i) => i).filter((i) => total(g.teams[i]) === max);
}

// Ligne d'historique, enregistrée sur tous les téléphones à la fin.
export function gameRecord(g, at = Date.now()) {
  const win = winners(g);
  return {
    id: g.id,
    at,
    words: Object.keys(g.cards).length,
    rounds: roundCount(g),
    players: g.teams.flatMap((t, i) =>
      t.members.map((pid) => ({ name: g.players[pid].name, won: win.includes(i), points: total(t), ...g.stats[pid] })),
    ),
  };
}

// Qui tient les boutons : le joueur dont c'est le tour, ou l'hôte à sa place.
export function controls(g, pid) {
  const cur = currentPid(g);
  if (pid === cur) return true;
  return pid === HOST_PID && !!(g.players[cur]?.local || g.takeover);
}

// Ce que chaque téléphone a le droit de voir : la carte ne part qu'à celui qui fait deviner.
export function viewFor(g, pid, connected = new Set(), now = Date.now()) {
  const playing = g.phase !== 'lobby';
  const cur = playing && g.phase !== 'end' ? currentPid(g) : null;
  const mine = !!cur && controls(g, pid);
  return {
    type: 'state',
    you: pid,
    code: g.code,
    phase: g.phase,
    settings: g.settings,
    turnSec: turnSec(g),
    players: g.players,
    connected: Object.keys(g.players).filter((p) => p === HOST_PID || g.players[p].local || connected.has(p)),
    teams: g.teams.map((t) => ({ members: t.members, scores: t.scores || [0, 0, 0], total: total(t) })),
    round: g.round || 0,
    rounds: roundCount(g),
    totalCards: playing ? Object.keys(g.cards).length : 0,
    left: playing ? g.pile.length : 0,
    currentPid: cur,
    currentTeam: cur ? g.turnTeam : null,
    guessers: cur ? guessers(g) : [],
    controls: mine,
    card: mine && g.phase === 'turn' ? { id: g.pile[0], text: g.cards[g.pile[0]] } : null,
    canPass: playing && canPass(g),
    foundCount: g.turn?.found.length || 0,
    remainingMs: g.phase === 'turn' ? Math.max(0, g.turn.endsAt - now) : null,
    review: mine && g.phase === 'review' ? g.turn.review.map((r) => ({ ...r, text: g.cards[r.id] })) : null,
    lastTurn: g.lastTurn || null,
    winners: g.phase === 'end' ? winners(g) : null,
    stats: g.phase === 'end' ? g.stats : null,
  };
}
