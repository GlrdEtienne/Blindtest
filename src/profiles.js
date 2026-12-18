// Profils des joueurs et palmarès au fil des parties.
// Stockés sur le téléphone de l'hôte (localStorage). Un joueur retrouve
// son profil en rejoignant avec le même prénom, quel que soit son téléphone.

import { normalize } from './scoring.js';

const KEY = 'bt.profiles';

export function profileKey(name) {
  return normalize(name).replace(/ /g, '') || null;
}

export function loadProfiles() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

export function saveProfiles(profiles) {
  localStorage.setItem(KEY, JSON.stringify(profiles));
}

function emptyProfile(key, name) {
  return { key, name, games: 0, wins: 0, podiums: 0, points: 0, best: 0, titles: 0, artists: 0, rounds: 0, lastPlayed: null };
}

// players : [{ name, score, titles, artists, rounds }]
// Renvoie les profils mis à jour (fonction pure, testable).
export function applyGame(profiles, players, date = new Date().toISOString()) {
  const out = { ...profiles };
  const sorted = [...players].sort((a, b) => b.score - a.score);
  for (const p of players) {
    const key = profileKey(p.name);
    if (!key) continue;
    // Rang avec ex æquo : 1 + nombre de joueurs strictement devant.
    const rank = 1 + sorted.filter((o) => o.score > p.score).length;
    const prev = out[key] || emptyProfile(key, p.name);
    out[key] = {
      ...prev,
      name: p.name,
      games: prev.games + 1,
      wins: prev.wins + (rank === 1 && p.score > 0 ? 1 : 0),
      podiums: prev.podiums + (rank <= 3 && players.length > 1 ? 1 : 0),
      points: prev.points + p.score,
      best: Math.max(prev.best, p.score),
      titles: prev.titles + (p.titles || 0),
      artists: prev.artists + (p.artists || 0),
      rounds: prev.rounds + (p.rounds || 0),
      lastPlayed: date,
    };
  }
  return out;
}

export function leaderboard(profiles) {
  return Object.values(profiles).sort(
    (a, b) => b.wins - a.wins || b.points - a.points || a.name.localeCompare(b.name),
  );
}

export function mergeProfiles(profiles, fromKey, intoKey) {
  const a = profiles[fromKey];
  const b = profiles[intoKey];
  if (!a || !b || fromKey === intoKey) return profiles;
  const out = { ...profiles };
  delete out[fromKey];
  out[intoKey] = {
    ...b,
    games: a.games + b.games,
    wins: a.wins + b.wins,
    podiums: a.podiums + b.podiums,
    points: a.points + b.points,
    best: Math.max(a.best, b.best),
    titles: a.titles + b.titles,
    artists: a.artists + b.artists,
    rounds: a.rounds + b.rounds,
    lastPlayed: [a.lastPlayed, b.lastPlayed].filter(Boolean).sort().pop() || null,
  };
  return out;
}

export function exportProfiles() {
  const blob = new Blob([JSON.stringify({ version: 1, profiles: loadProfiles() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `blindtest-profils-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importProfiles(file) {
  const data = JSON.parse(await file.text());
  const incoming = data?.profiles;
  if (!incoming || typeof incoming !== 'object') throw new Error('Fichier de profils non reconnu.');
  saveProfiles(incoming);
  return incoming;
}
