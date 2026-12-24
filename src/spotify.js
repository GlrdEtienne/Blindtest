// Connexion Spotify (OAuth PKCE, sans secret) et appels à l'API Web.
// Seul l'hôte se connecte : il pilote la lecture sur son appli Spotify
// (Spotify Connect), ce qui demande un compte Premium.

import { DEFAULT_CLIENT_ID } from './config.js';

const SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
].join(' ');

const LS = {
  clientId: 'bt.spotify.clientId',
  token: 'bt.spotify.token',
  verifier: 'bt.spotify.verifier',
};

export function redirectUri() {
  return location.origin + import.meta.env.BASE_URL;
}

export function getClientId() {
  return localStorage.getItem(LS.clientId) || DEFAULT_CLIENT_ID || '';
}

export function setClientId(id) {
  localStorage.setItem(LS.clientId, id.trim());
}

function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function login() {
  const clientId = getClientId();
  if (!clientId) throw new Error('Client ID Spotify manquant');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(64)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  localStorage.setItem(LS.verifier, verifier);
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: SCOPES,
    state: 'host',
  });
  location.href = `https://accounts.spotify.com/authorize?${params}`;
}

function saveToken(data) {
  const prev = readToken();
  const tok = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || prev?.refresh_token,
    expires_at: Date.now() + (data.expires_in - 60) * 1000,
  };
  localStorage.setItem(LS.token, JSON.stringify(tok));
  return tok;
}

function readToken() {
  try {
    return JSON.parse(localStorage.getItem(LS.token));
  } catch {
    return null;
  }
}

export function isLoggedIn() {
  return !!readToken()?.refresh_token;
}

export function logout() {
  localStorage.removeItem(LS.token);
}

async function tokenRequest(body) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: getClientId(), ...body }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.error || 'Erreur de connexion Spotify');
  return saveToken(data);
}

// À appeler au chargement : termine la connexion si on revient de Spotify.
// Renvoie true si une connexion vient d'aboutir.
export async function handleRedirect() {
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  if (!code && !error) return false;
  history.replaceState(null, '', redirectUri());
  if (error) throw new Error(`Spotify a refusé la connexion (${error})`);
  const verifier = localStorage.getItem(LS.verifier);
  if (!verifier) throw new Error('Connexion interrompue, réessaie depuis le même navigateur.');
  await tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    code_verifier: verifier,
  });
  localStorage.removeItem(LS.verifier);
  return true;
}

async function accessToken() {
  const tok = readToken();
  if (!tok) throw new Error('Pas connecté à Spotify');
  if (Date.now() < tok.expires_at) return tok.access_token;
  const fresh = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tok.refresh_token });
  return fresh.access_token;
}

export async function api(path, { method = 'GET', body, query } = {}) {
  const url = new URL(path.startsWith('http') ? path : `https://api.spotify.com/v1${path}`);
  if (query) Object.entries(query).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = data?.error?.message || `Erreur Spotify ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.reason = data?.error?.reason;
    throw err;
  }
  return data;
}

// Format interne d'un morceau, partagé avec les joueurs à la révélation.
export function toTrack(t) {
  if (!t || t.type !== 'track' || !t.uri || t.is_local) return null;
  return {
    id: t.id,
    uri: t.uri,
    title: t.name,
    artists: (t.artists || []).map((a) => a.name),
    year: parseInt(String(t.album?.release_date || '').slice(0, 4), 10) || null,
    cover: t.album?.images?.[1]?.url || t.album?.images?.[0]?.url || null,
    durationMs: t.duration_ms,
  };
}

export async function me() {
  return api('/me');
}

export async function myPlaylists() {
  const out = [];
  let next = '/me/playlists?limit=50';
  while (next && out.length < 300) {
    const page = await api(next);
    out.push(...page.items.filter(Boolean));
    next = page.next;
  }
  return out;
}

export function parsePlaylistId(input) {
  const m = String(input).match(/playlist[/:]([A-Za-z0-9]{22})/);
  if (m) return m[1];
  return /^[A-Za-z0-9]{22}$/.test(input.trim()) ? input.trim() : null;
}

export async function playlistTracks(playlistId, max = 500) {
  const out = [];
  let next = `/playlists/${playlistId}/items?limit=50`;
  while (next && out.length < max) {
    const page = await api(next);
    for (const it of page.items || []) {
      const tr = toTrack(it.item || it.track);
      if (tr) out.push(tr);
    }
    next = page.next;
  }
  return out;
}

export async function likedTracks(max = 500) {
  const out = [];
  let next = '/me/tracks?limit=50';
  while (next && out.length < max) {
    const page = await api(next);
    for (const it of page.items || []) {
      const tr = toTrack(it.track);
      if (tr) out.push(tr);
    }
    next = page.next;
  }
  return out;
}

export async function searchTracks(q, offset = 0) {
  const data = await api('/search', { query: { q, type: 'track', limit: 10, offset } });
  return (data?.tracks?.items || []).map(toTrack).filter(Boolean);
}

// Récupère jusqu'à `max` morceaux pour une recherche (10 par page, limite Spotify).
export async function searchMany(q, max = 100) {
  const out = [];
  const seen = new Set();
  for (let offset = 0; offset < max; offset += 10) {
    const page = await searchTracks(q, offset);
    for (const t of page) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
    if (page.length < 10) break;
  }
  return out;
}

export async function devices() {
  const data = await api('/me/player/devices');
  return data?.devices || [];
}

export async function play(uri, deviceId, positionMs = 0) {
  await api('/me/player/play', {
    method: 'PUT',
    query: { device_id: deviceId },
    body: { uris: [uri], position_ms: positionMs },
  });
}

// Déplace la lecture en cours vers un autre appareil.
export async function transfer(deviceId, playing) {
  await api('/me/player', { method: 'PUT', body: { device_ids: [deviceId], play: playing } });
}

export async function pause(deviceId) {
  try {
    await api('/me/player/pause', { method: 'PUT', query: { device_id: deviceId } });
  } catch {
    // Déjà en pause : on ignore.
  }
}

export async function resume(deviceId) {
  try {
    await api('/me/player/play', { method: 'PUT', query: { device_id: deviceId } });
  } catch {
    // ignore
  }
}
