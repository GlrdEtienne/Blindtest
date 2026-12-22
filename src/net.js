// Communication temps réel entre téléphones via WebRTC (PeerJS).
// Le téléphone de l'hôte est le « serveur » : il garde l'état de la partie
// et l'envoie aux joueurs. Aucun serveur à héberger nous-mêmes.
// Si le lien direct ne passe pas (fréquent en 4G/5G), on passe par un relais (relay.js).

import Peer from 'peerjs';
import { PEER_PREFIX } from './config.js';
import { RELAY_URLS, relayHost, relayJoin } from './relay.js';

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

// Délai laissé au lien direct avant d'essayer aussi le relais.
const DIRECT_MS = 3000;
// Temps laissé à un relais avant d'essayer le suivant.
const RELAY_MS = 9000;

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function randomCode() {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
}

// Côté hôte.
// onMessage(pid, msg, conn), onPlayerLeft(pid), onStatus(text|null)
export function createHost(code, { onMessage, onPlayerLeft, onStatus, onReady, onIdTaken, prefix = PEER_PREFIX }) {
  let peer;
  let destroyed = false;
  const conns = new Map(); // pid -> conn (lien direct ou relais)
  let relay;
  let relayCode;

  // Mêmes règles pour un lien direct et pour un lien par relais.
  const onData = (conn, msg) => {
    if (msg?.type === 'hello' && msg.pid) {
      const old = conns.get(msg.pid);
      conns.set(msg.pid, conn);
      conn.pid = msg.pid;
      if (old && old !== conn) old.close();
    }
    if (conn.pid) onMessage(conn.pid, msg, conn);
  };
  const onClose = (conn) => {
    if (conn.pid && conns.get(conn.pid) === conn) {
      conns.delete(conn.pid);
      onPlayerLeft?.(conn.pid);
    }
  };

  function startRelay() {
    if (destroyed || relayCode === code) return;
    relay?.destroy();
    relayCode = code;
    relay = relayHost(prefix + code, { onData, onClose });
  }
  // Même si la mise en relation PeerJS ne répond pas, le relais doit être ouvert.
  const relayTimer = setTimeout(startRelay, 5000);

  function start(attempt = 0) {
    peer = new Peer(prefix + code, PEER_OPTIONS);
    const thisPeer = peer;
    peer.on('open', () => {
      onStatus?.(null);
      startRelay();
      onReady?.();
    });
    peer.on('connection', (conn) => {
      conn.on('data', (msg) => onData(conn, msg));
      conn.on('close', () => onClose(conn));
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
      clearTimeout(relayTimer);
      relay?.destroy();
      peer?.destroy();
    },
  };
}

// Côté joueur : se connecte à la salle et se reconnecte tout seul.
// Le lien direct est essayé d'abord ; s'il tarde, le relais est essayé en parallèle
// et le premier qui répond est gardé.
export function joinRoom(code, hello, { onMessage, onStatus, prefix = PEER_PREFIX }) {
  let peer;
  let conn; // tentative directe en cours
  let link = null; // lien utilisé
  let destroyed = false;
  let retryTimer;
  let relay = null; // tentative par relais en cours
  let relayTimer = null;
  let relayTry = 0;

  function scheduleRetry(text) {
    if (destroyed || link?.open) return;
    onStatus(text || 'Connexion à la salle…');
    armRelay();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, 2000);
  }

  function use(newLink) {
    link = newLink;
    clearTimeout(retryTimer);
    clearTimeout(relayTimer);
    relayTimer = null;
    if (newLink !== relay) {
      relay?.close();
      relay = null;
    } else {
      const direct = conn;
      conn = null; // sa fermeture ne doit pas relancer une connexion
      direct?.close();
    }
    onStatus(null);
    newLink.send({ type: 'hello', ...hello() });
  }

  function armRelay(delay = DIRECT_MS) {
    if (destroyed || relay || relayTimer || link?.open) return;
    relayTimer = setTimeout(tryRelay, delay);
  }

  function tryRelay() {
    relayTimer = null;
    if (destroyed || link?.open) return;
    const again = () => {
      relay = null;
      armRelay(500);
    };
    const attempt = relayJoin(prefix + code, RELAY_URLS[relayTry++ % RELAY_URLS.length], {
      onOpen: use,
      onData: onMessage,
      onClose: () => {
        if (relay !== attempt) return;
        const wasUsed = link === attempt;
        if (wasUsed) link = null;
        again();
        if (wasUsed) scheduleRetry('Connexion perdue, reconnexion…');
      },
    });
    relay = attempt;
    setTimeout(() => {
      if (relay !== attempt || attempt.open) return;
      attempt.close();
      again();
    }, RELAY_MS);
  }

  function connect() {
    if (destroyed || link?.open) return;
    armRelay();
    if (!peer || peer.destroyed) {
      peer = new Peer(PEER_OPTIONS);
      peer.on('open', connect);
      peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') scheduleRetry("Salle introuvable pour l'instant… (vérifie le code)");
        else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
          // Un lien déjà ouvert continue sans le serveur de mise en relation.
          if (link?.open) return;
          peer.destroy();
          scheduleRetry('Réseau perdu, reconnexion…');
        } else console.warn('PeerJS', err.type, err);
      });
      peer.on('disconnected', () => !destroyed && !peer.destroyed && peer.reconnect());
      return;
    }
    if (!peer.open) return;
    const previous = conn;
    conn = null;
    previous?.close();
    const c = peer.connect(prefix + code, { reliable: true });
    conn = c;
    const timeout = setTimeout(() => {
      if (!c.open && conn === c) {
        conn = null;
        c.close();
        scheduleRetry();
      }
    }, 8000);
    c.on('open', () => {
      clearTimeout(timeout);
      if (conn !== c || link?.open) c.close();
      else use(c);
    });
    c.on('data', (msg) => link === c && onMessage(msg));
    c.on('close', () => {
      clearTimeout(timeout);
      if (link === c) link = null;
      if (conn === c) {
        conn = null;
        scheduleRetry('Connexion perdue, reconnexion…');
      }
    });
  }

  onStatus('Connexion à la salle…');
  connect();

  return {
    send(msg) {
      if (link?.open) link.send(msg);
    },
    wake() {
      if (!link?.open) {
        clearTimeout(retryTimer);
        connect();
      }
    },
    destroy() {
      destroyed = true;
      clearTimeout(retryTimer);
      clearTimeout(relayTimer);
      relay?.close();
      conn?.close();
      peer?.destroy();
    },
  };
}
