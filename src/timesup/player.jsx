// Téléphone d'un joueur : affiche ce que l'hôte envoie et lui renvoie les actions.

import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_VERSION, TIMESUP_PREFIX } from '../config.js';
import { joinRoom } from '../net.js';
import { playerId } from '../player.jsx';
import { RefreshButton, hardRefresh, useOnWake, useWakeLock } from '../ui.jsx';
import { CustomCards } from './cards.jsx';
import { GameView } from './view.jsx';
import { loadCards, loadGames, mergeCards, mergeGames, saveCards, saveGames } from './library.js';

export function TimesUpPlayer({ code, name, onExit }) {
  const [state, setState] = useState(null);
  const [status, setStatus] = useState('Connexion…');
  const [endsAt, setEndsAt] = useState(0);
  const [versionMismatch, setVersionMismatch] = useState(false);
  const [, setTick] = useState(0);
  const netRef = useRef(null);
  const pid = playerId();

  useWakeLock(true);

  useEffect(() => {
    const hello = () => ({
      pid,
      name,
      version: APP_VERSION,
      cards: Object.values(loadCards()),
      gameIds: Object.keys(loadGames()),
    });
    const net = joinRoom(code, hello, {
      prefix: TIMESUP_PREFIX,
      onStatus: setStatus,
      onMessage: (msg) => {
        if (msg.type === 'state') {
          // Version différente de l'hôte : on recharge une fois, puis on revient dans la salle.
          if (msg.version && APP_VERSION !== 'dev' && msg.version !== APP_VERSION) {
            if (sessionStorage.getItem('bt.reloadedFor') !== msg.version) {
              sessionStorage.setItem('bt.reloadedFor', msg.version);
              hardRefresh();
              return;
            }
            setVersionMismatch(true);
          }
          setState(msg);
          if (msg.remainingMs != null) setEndsAt(Date.now() + msg.remainingMs);
        } else if (msg.type === 'sync') {
          if (msg.cards) saveCards(mergeCards(loadCards(), msg.cards));
          if (msg.games) saveGames(mergeGames(loadGames(), msg.games));
          if (msg.wantGames?.length) {
            const mine = loadGames();
            net.send({ type: 'sync', games: msg.wantGames.map((id) => mine[id]).filter(Boolean) });
          }
          setTick((t) => t + 1);
        }
      },
    });
    netRef.current = net;
    return () => net.destroy();
  }, [code, name]);

  useOnWake(() => netRef.current?.wake());

  const act = (msg) => netRef.current?.send(msg);

  return (
    <div class="screen">
      <header class="bar">
        <div>
          Salle <b class="code">{code}</b> · {name}
        </div>
        <div class="row-buttons">
          <RefreshButton />
          <button class="btn small ghost" onClick={() => confirm('Quitter la partie ?') && onExit()}>
            Quitter
          </button>
        </div>
      </header>
      {status && <p class="status">{status}</p>}
      {versionMismatch && (
        <p class="status">Ton jeu n'est pas à la même version que celui de l'hôte. Demande-lui de recharger le sien.</p>
      )}
      {!state && !status && <div class="card center">Chargement…</div>}
      {state && (
        <GameView
          s={state}
          endsAt={endsAt}
          act={act}
          lobbyExtra={<CustomCards me={name} onChange={(cards) => act({ type: 'sync', cards })} />}
        />
      )}
    </div>
  );
}
