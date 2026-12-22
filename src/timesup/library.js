// Cartes perso et historique des parties de Time's Up.
//
// Chaque téléphone garde sa copie. À chaque fois qu'on se retrouve dans une salle,
// les copies sont fusionnées : tout le monde repart avec toutes les cartes et
// toutes les parties. Les fusions donnent le même résultat dans n'importe quel ordre.

import { normalize } from '../scoring.js';
import { profileKey } from '../profiles.js';

const CARDS_KEY = 'tu.cards';
const GAMES_KEY = 'tu.games';
const SEEN_KEY = 'tu.seen';
export const CARD_MAX = 60;

export const cardId = (text) => normalize(text);

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // stockage plein : pas bloquant
  }
}

// ---------- cartes perso : { id: { id, text, by, at, deleted? } } ----------
export function makeCard(text, by, at = Date.now()) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, CARD_MAX);
  const id = cardId(clean);
  return id ? { id, text: clean, by: String(by || '').slice(0, 20), at } : null;
}

// Pour une même carte, la modification la plus récente gagne (ajout ou suppression).
export function mergeCards(mine, incoming) {
  const out = { ...mine };
  for (const c of Array.isArray(incoming) ? incoming : []) {
    const card = makeCard(c?.text, c?.by, Number(c?.at) || 0);
    if (!card) continue;
    if (c.deleted) card.deleted = true;
    const prev = out[card.id];
    if (!prev || card.at > prev.at || (card.at === prev.at && card.deleted && !prev.deleted)) out[card.id] = card;
  }
  return out;
}

export const loadCards = () => read(CARDS_KEY, {});
export const saveCards = (cards) => write(CARDS_KEY, cards);
export const activeCards = (cards) =>
  Object.values(cards)
    .filter((c) => !c.deleted)
    .sort((a, b) => b.at - a.at);

// ---------- parties : { id: { id, at, words, rounds, players: [...] } } ----------
export function mergeGames(mine, incoming) {
  const out = { ...mine };
  for (const g of Array.isArray(incoming) ? incoming : []) {
    if (typeof g?.id !== 'string' || !Array.isArray(g.players) || out[g.id]) continue;
    out[g.id] = g;
  }
  return out;
}

export const loadGames = () => read(GAMES_KEY, {});
export const saveGames = (games) => write(GAMES_KEY, games);

// Statistiques par prénom, calculées à partir de l'historique.
export function computeStats(games) {
  const out = {};
  for (const g of Object.values(games).sort((a, b) => a.at - b.at)) {
    for (const p of g.players) {
      const key = profileKey(String(p.name || ''));
      if (!key) continue;
      const s = (out[key] = out[key] || { key, name: p.name, games: 0, wins: 0, found: 0, turns: 0, best: 0 });
      s.name = p.name;
      s.games += 1;
      s.wins += p.won ? 1 : 0;
      s.found += p.found || 0;
      s.turns += p.turns || 0;
      s.best = Math.max(s.best, p.best || 0);
    }
  }
  return out;
}

export const rankStats = (stats) =>
  Object.values(stats).sort((a, b) => b.wins - a.wins || b.found - a.found || a.name.localeCompare(b.name));

// ---------- cartes déjà jouées sur ce téléphone (pour varier les parties) ----------
export const loadSeen = () => read(SEEN_KEY, {});
export function markSeen(ids, at = Date.now()) {
  const seen = loadSeen();
  for (const id of ids) seen[id] = at;
  write(SEEN_KEY, seen);
}
