// Communication temps réel entre téléphones via WebRTC (PeerJS).
// Le téléphone de l'hôte est le « serveur » : il garde l'état de la partie
// et l'envoie aux joueurs. Aucun serveur à héberger nous-mêmes.

import Peer from 'peerjs';
import { PEER_PREFIX } from './config.js';

const env = import.meta.env || {};
const PEER_OPTIONS = {
  debug: 1,
  // Serveur de mise en relation : celui, gratuit, de PeerJS par défaut.
  // VITE_PEER_HOST permet d'en utiliser un autre (tests en local).
  ...(env.VITE_PEER_HOST
    ? { host: env.VITE_PEER_HOST, port: +env.VITE_PEER_PORT || 9000, path: env.VITE_PEER_PATH || '/', secure: false }
    : {}),
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function randomCode() {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
}

// Côté hôte.
// onMessage(pid, msg, conn), onPlayerLeft(pid), onStatus(text|null)
export function createHost(code, { onMessage, onPlayerLeft, onStatus, onReady, onIdTaken, prefix = PEER_PREFIX }) {
  let peer;
  let destroyed = false;
  const conns = new Map(); // pid -> conn

  function start(attempt = 0) {
    peer = new Peer(prefix + code, PEER_OPTIONS);
    const thisPeer = peer;
    peer.on('open', () => {
      onStatus?.(null);
      onReady?.();
    });
    peer.on('connection', (conn) => {
      conn.on('data', (msg) => {
        if (msg?.type === 'hello' && msg.pid) {
          const old = conns.get(msg.pid);
          if (old && old !== conn) old.close();
          conns.set(msg.pid, conn);
          conn.pid = msg.pid;
        }
        if (conn.pid) onMessage(conn.pid, msg, conn);
      });
      conn.on('close', () => {
        if (conn.pid && conns.get(conn.pid) === conn) {
          conns.delete(conn.pid);
          onPlayerLeft?.(conn.pid);
        }
      });
    });
    peer.on('disconnected', () => {
      if (destroyed) return;
      onStatus?.('Reconnexion au réseau…');
      setTimeout(() => !destroyed && !peer.destroyed && peer.reconnect(), 1000);
    });
    peer.on('error', (err) => {
      if (destroyed || thisPeer !== peer) return;
      if (err.type === 'unavailable-id') {
        // L'ancienne session de ce code n'a pas encore expiré, ou code déjà pris.
        thisPeer.destroy();
        const newCode = attempt === 0 ? onIdTaken?.() : null;
        if (newCode) {
          code = newCode;
          start(0);
          return;
        }
        onStatus?.('Code de salle encore occupé, nouvel essai…');
        setTimeout(() => !destroyed && start(attempt + 1), 3000);
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        onStatus?.('Connexion perdue, reconnexion…');
        setTimeout(() => {
          if (destroyed) return;
          if (peer.destroyed) start(attempt + 1);
          else if (peer.disconnected) peer.reconnect();
        }, 2000);
      } else {
        console.warn('PeerJS', err.type, err);
      }
    });
  }
  start();

  return {
    send(pid, msg) {
      const c = conns.get(pid);
      if (c?.open) c.send(msg);
    },
    broadcast(makeMsg) {
      for (const [pid, c] of conns) if (c.open) c.send(makeMsg(pid));
    },
    connected: () => new Set(conns.keys()),
    // Au retour au premier plan (iPhone qui a mis l'appli en veille).
    wake() {
      if (destroyed) return;
      if (peer.destroyed) start(1);
      else if (peer.disconnected) peer.reconnect();
    },
    destroy() {
      destroyed = true;
      peer?.destroy();
    },
  };
}

// Côté joueur : se connecte à la salle et se reconnecte tout seul.
export function joinRoom(code, hello, { onMessage, onStatus, prefix = PEER_PREFIX }) {
  let peer;
  let conn;
  let destroyed = false;
  let retryTimer;

  function scheduleRetry(text) {
    if (destroyed) return;
    onStatus(text || 'Connexion à la salle…');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, 2000);
  }

  function connect() {
    if (destroyed) return;
    if (!peer || peer.destroyed) {
      peer = new Peer(PEER_OPTIONS);
      peer.on('open', connect);
      peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') scheduleRetry("Salle introuvable pour l'instant… (vérifie le code)");
        else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
          peer.destroy();
          scheduleRetry('Réseau perdu, reconnexion…');
        } else console.warn('PeerJS', err.type, err);
      });
      peer.on('disconnected', () => !destroyed && !peer.destroyed && peer.reconnect());
      return;
    }
    if (!peer.open) return;
    conn?.close();
    const c = peer.connect(prefix + code, { reliable: true });
    conn = c;
    const timeout = setTimeout(() => {
      if (!c.open) {
        c.close();
        scheduleRetry();
      }
    }, 8000);
    c.on('open', () => {
      clearTimeout(timeout);
      onStatus(null);
      c.send({ type: 'hello', ...hello() });
    });
    c.on('data', onMessage);
    c.on('close', () => {
      clearTimeout(timeout);
      if (conn === c) scheduleRetry('Connexion perdue, reconnexion…');
    });
  }

  onStatus('Connexion à la salle…');
  connect();

  return {
    send(msg) {
      if (conn?.open) conn.send(msg);
    },
    wake() {
      if (!conn?.open) {
        clearTimeout(retryTimer);
        connect();
      }
    },
    destroy() {
      destroyed = true;
      clearTimeout(retryTimer);
      conn?.close();
      peer?.destroy();
    },
  };
}
