import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import * as sp from './spotify.js';
import { Host, loadSavedGame, clearSavedGame } from './host.jsx';
import { Player } from './player.jsx';
import { RefreshButton } from './ui.jsx';
import { Hub } from './hub.jsx';
import { TimesUpHome } from './timesup/home.jsx';
import { TimesUpHost, clearSavedTimesUp } from './timesup/host.jsx';
import { TimesUpPlayer } from './timesup/player.jsx';
import { TimesUpTraining } from './timesup/training.jsx';
import './style.css';

const params = new URLSearchParams(location.search);
// Paramètre ajouté par le bouton de mise à jour : on le retire de l'adresse.
if (params.has('v')) {
  params.delete('v');
  const qs = params.toString();
  history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : ''));
}

const LINK_GAME = params.get('jeu') === 'timesup' ? 'timesup' : 'blindtest';

function BlindtestHome({ onHost, onJoin, onBack, loggedIn, error }) {
  const [code, setCode] = useState((params.get('salle') || localStorage.getItem('bt.lastCode') || '').toUpperCase());
  const [name, setName] = useState(localStorage.getItem('bt.name') || '');
  const [showHost, setShowHost] = useState(!params.get('salle'));
  const [clientId, setClientId] = useState(sp.getClientId());
  const [busy, setBusy] = useState(false);
  const saved = loadSavedGame();

  const join = (e) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c.length !== 4 || !name.trim()) return;
    localStorage.setItem('bt.name', name.trim());
    localStorage.setItem('bt.lastCode', c);
    onJoin(c, name.trim());
  };

  return (
    <div class="screen">
      <div class="home-refresh">
        <button class="btn small ghost" onClick={onBack}>
          ‹ Accueil
        </button>
        <RefreshButton />
      </div>
      <h1 class="logo">🎵 Blindtest</h1>
      {error && <p class="error">{error}</p>}

      <form class="card" onSubmit={join}>
        <h2>Rejoindre une partie</h2>
        <label>
          Ton prénom
          <input value={name} maxLength={20} onInput={(e) => setName(e.currentTarget.value)} autocomplete="given-name" />
        </label>
        <label>
          Code de la salle
          <input
            class="code-input"
            value={code}
            maxLength={4}
            onInput={(e) => setCode(e.currentTarget.value.toUpperCase().replace(/[^A-Z]/g, ''))}
            autocapitalize="characters"
            autocomplete="off"
            placeholder="ABCD"
          />
        </label>
        <button class="btn primary" disabled={code.length !== 4 || !name.trim()}>
          Rejoindre
        </button>
      </form>

      {!showHost && (
        <button class="btn ghost" onClick={() => setShowHost(true)}>
          Je suis l'hôte
        </button>
      )}

      {showHost && (
        <div class="card">
          <h2>Organiser une partie</h2>
          <p class="muted small">L'hôte a besoin de Spotify Premium : la musique sort de son appli Spotify.</p>
          {saved && (
            <button
              class="btn primary"
              onClick={() => onHost(saved)}
            >
              Reprendre la partie en cours ({saved.code})
            </button>
          )}
          {loggedIn ? (
            <>
              <label>
                Ton prénom
                <input value={name} maxLength={20} onInput={(e) => setName(e.currentTarget.value)} />
              </label>
              <button
                class={`btn ${saved ? '' : 'primary'}`}
                onClick={() => {
                  if (saved && !confirm('Abandonner la partie en cours ?')) return;
                  clearSavedGame();
                  localStorage.setItem('bt.name', name.trim());
                  onHost(null, name.trim() || 'Hôte');
                }}
              >
                Créer une nouvelle partie
              </button>
              <button
                class="btn small ghost"
                onClick={() => {
                  sp.logout();
                  location.reload();
                }}
              >
                Se déconnecter de Spotify
              </button>
            </>
          ) : (
            <>
              <button
                class="btn primary"
                disabled={busy || !clientId}
                onClick={async () => {
                  setBusy(true);
                  sp.setClientId(clientId);
                  await sp.login();
                }}
              >
                Se connecter à Spotify
              </button>
              <details>
                <summary class="muted small">Réglages avancés</summary>
                <label>
                  Client ID Spotify
                  <input value={clientId} onInput={(e) => setClientId(e.currentTarget.value.trim())} />
                </label>
              </details>
            </>
          )}
        </div>
      )}
      <p class="muted small center">Astuce : ajoute le jeu à l'écran d'accueil (Partager → « Sur l'écran d'accueil ») pour l'avoir comme une appli.</p>
    </div>
  );
}

// Vue de départ : salle en cours, lien d'invitation, retour de Spotify, ou accueil.
function firstView() {
  if (params.get('code') || params.get('error')) return { name: 'blindtest' };
  try {
    // Un joueur dont la page s'est rechargée revient directement dans sa salle.
    const a = JSON.parse(sessionStorage.getItem('bt.active'));
    if (a?.code && a?.playerName) return { name: a.game === 'timesup' ? 'timesup-player' : 'player', ...a };
  } catch {
    // ignore
  }
  if (params.get('salle')) return { name: LINK_GAME };
  // Après une mise à jour, on revient sur l'écran du jeu (pour « Reprendre la partie »).
  const last = sessionStorage.getItem('bt.screen');
  return { name: last === 'blindtest' || last === 'timesup' ? last : 'hub' };
}

function App() {
  const [view, setView] = useState(firstView);
  const [loggedIn, setLoggedIn] = useState(sp.isLoggedIn());
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    sp.handleRedirect()
      .then((ok) => ok && setLoggedIn(true))
      .catch((e) => setError(e.message))
      .finally(() => setReady(true));
  }, []);

  if (!ready) return <div class="screen center">Chargement…</div>;

  // name : 'hub', 'blindtest' ou 'timesup'.
  const go = (name) => {
    history.replaceState(null, '', import.meta.env.BASE_URL);
    params.delete('salle');
    sessionStorage.removeItem('bt.active');
    sessionStorage.setItem('bt.screen', name);
    setView({ name });
    window.scrollTo(0, 0);
  };
  const join = (game, code, playerName) => {
    sessionStorage.setItem('bt.active', JSON.stringify({ game, code, playerName }));
    sessionStorage.setItem('bt.screen', game);
    setView({ name: game === 'timesup' ? 'timesup-player' : 'player', code, playerName });
  };

  switch (view.name) {
    case 'host':
      return <Host resume={view.resume} hostName={view.hostName} onExit={() => go('blindtest')} />;
    case 'player':
      return <Player code={view.code} name={view.playerName} onExit={() => go('blindtest')} />;
    case 'timesup-host':
      return <TimesUpHost resume={view.resume} hostName={view.hostName} onExit={() => go('timesup')} />;
    case 'timesup-player':
      return <TimesUpPlayer code={view.code} name={view.playerName} onExit={() => go('timesup')} />;
    case 'timesup-training':
      return <TimesUpTraining onExit={() => go('timesup')} />;
    case 'timesup':
      return (
        <TimesUpHome
          linkCode={params.get('salle')}
          onBack={() => go('hub')}
          onJoin={(code, name) => join('timesup', code, name)}
          onTrain={() => {
            setView({ name: 'timesup-training' });
            window.scrollTo(0, 0);
          }}
          onHost={(resume, hostName) => {
            if (!resume) clearSavedTimesUp();
            setView({ name: 'timesup-host', resume, hostName });
          }}
        />
      );
    case 'blindtest':
      return (
        <BlindtestHome
          loggedIn={loggedIn}
          error={error}
          onBack={() => go('hub')}
          onHost={(resume, hostName) => setView({ name: 'host', resume, hostName })}
          onJoin={(code, name) => join('blindtest', code, name)}
        />
      );
    default:
      return <Hub onPlay={go} />;
  }
}

render(<App />, document.getElementById('app'));

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}
