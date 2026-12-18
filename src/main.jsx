import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import * as sp from './spotify.js';
import { Host, loadSavedGame, clearSavedGame } from './host.jsx';
import { Player } from './player.jsx';
import { RefreshButton } from './ui.jsx';
import './style.css';

const params = new URLSearchParams(location.search);
// Paramètre ajouté par le bouton de mise à jour : on le retire de l'adresse.
if (params.has('v')) {
  params.delete('v');
  const qs = params.toString();
  history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : ''));
}

function Home({ onHost, onJoin, loggedIn, error }) {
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

function App() {
  // Un joueur dont la page s'est rechargée revient directement dans sa salle.
  const [view, setView] = useState(() => {
    try {
      const a = JSON.parse(sessionStorage.getItem('bt.active'));
      if (a?.code && a?.playerName && !params.get('code')) return { name: 'player', ...a };
    } catch {
      // ignore
    }
    return { name: 'home' };
  });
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

  const home = () => {
    history.replaceState(null, '', import.meta.env.BASE_URL);
    sessionStorage.removeItem('bt.active');
    setView({ name: 'home' });
  };

  if (view.name === 'host') return <Host resume={view.resume} hostName={view.hostName} onExit={home} />;
  if (view.name === 'player') return <Player code={view.code} name={view.playerName} onExit={home} />;
  return (
    <Home
      loggedIn={loggedIn}
      error={error}
      onHost={(resume, hostName) => setView({ name: 'host', resume, hostName })}
      onJoin={(code, playerName) => {
        sessionStorage.setItem('bt.active', JSON.stringify({ code, playerName }));
        setView({ name: 'player', code, playerName });
      }}
    />
  );
}

render(<App />, document.getElementById('app'));

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}
