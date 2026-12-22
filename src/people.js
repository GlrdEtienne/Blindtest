// Profils connus de ce téléphone, tous jeux confondus.
// Un profil = un prénom ; les stats viennent de chaque jeu.

import { loadProfiles, profileKey } from './profiles.js';
import { computeStats, loadGames } from './timesup/library.js';

const PEOPLE_KEY = 'bt.people';
const SEEN_KEY = 'bt.seenProfiles';
const CURRENT_KEY = 'bt.name';

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

export const currentName = () => localStorage.getItem(CURRENT_KEY) || '';

export function chooseProfile(name) {
  const clean = name.trim().slice(0, 20);
  const key = profileKey(clean);
  if (!key) return;
  localStorage.setItem(CURRENT_KEY, clean);
  const people = read(PEOPLE_KEY);
  people[key] = clean;
  localStorage.setItem(PEOPLE_KEY, JSON.stringify(people));
}

// Les stats de blindtest sont tenues par l'hôte : on garde ici la dernière copie reçue.
export function rememberProfile(profile) {
  if (!profile?.key) return;
  const seen = read(SEEN_KEY);
  seen[profile.key] = profile;
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
}

export function listPeople() {
  const names = {};
  for (const s of Object.values(computeStats(loadGames()))) names[s.key] = s.name;
  for (const p of Object.values(loadProfiles())) names[p.key] = p.name;
  Object.assign(names, read(PEOPLE_KEY));
  const current = currentName();
  if (profileKey(current)) names[profileKey(current)] = current;
  return Object.entries(names)
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function statsFor(name) {
  const key = profileKey(name);
  const local = loadProfiles()[key];
  const seen = read(SEEN_KEY)[key];
  return {
    blindtest: (seen?.games || 0) > (local?.games || 0) ? seen : local || null,
    timesup: computeStats(loadGames())[key] || null,
  };
}
