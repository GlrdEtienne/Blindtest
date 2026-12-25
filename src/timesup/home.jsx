// Écran d'entrée de Time's Up : rejoindre ou créer une salle, cartes perso, palmarès.

import { useState } from 'preact/hooks';
import { chooseProfile, currentName } from '../people.js';
import { profileKey } from '../profiles.js';
import { RefreshButton } from '../ui.jsx';
import { CustomCards } from './cards.jsx';
import { computeStats, loadGames, rankStats } from './library.js';
import { loadSavedTimesUp } from './host.jsx';

export function StatsTable({ rows, highlight = [] }) {
  if (!rows.length) return null;
  return (
    <div class="card">
      <h3>🏆 Palmarès Time's Up</h3>
      <table class="lb">
        <thead>
          <tr>
            <th></th>
            <th>Joueur</th>
            <th title="Victoires">🥇</th>
            <th>Parties</th>
            <th title="Cartes que ce joueur a fait deviner, en moyenne par tour">Moy./tour</th>
            <th title="Plus de cartes trouvées en un seul tour">Record</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s, i) => (
            <tr key={s.key} class={highlight.includes(s.key) ? 'me' : ''}>
              <td class="muted">{i + 1}</td>
              <td>{s.name}</td>
              <td>{s.wins}</td>
              <td>{s.games}</td>
              <td>{s.turns ? (s.found / s.turns).toFixed(1).replace('.', ',') : '–'}</td>
              <td>{s.best}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TimesUpHome({ linkCode, onBack, onHost, onJoin, onTrain }) {
  const [code, setCode] = useState((linkCode || localStorage.getItem('tu.lastCode') || '').toUpperCase());
  const [name, setName] = useState(currentName());
  const saved = loadSavedTimesUp();
  const okName = !!profileKey(name);

  const join = (e) => {
    e.preventDefault();
    if (code.length !== 4 || !okName) return;
    chooseProfile(name);
    localStorage.setItem('tu.lastCode', code);
    onJoin(code, currentName());
  };

  return (
    <div class="screen">
      <div class="home-refresh">
        <button class="btn small ghost" onClick={onBack}>
          ‹ Accueil
        </button>
        <RefreshButton />
      </div>
      <h1 class="logo">⏳ Time's Up</h1>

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
        <button class="btn primary" disabled={code.length !== 4 || !okName}>
          Rejoindre
        </button>
      </form>

      {!linkCode && (
        <div class="card">
          <h2>Organiser une partie</h2>
          <p class="muted small">Ton téléphone garde la partie : laisse l'appli ouverte. Les joueurs sans téléphone peuvent jouer sur le tien.</p>
          {saved && (
            <button class="btn primary" onClick={() => onHost(saved)}>
              Reprendre la partie en cours ({saved.code})
            </button>
          )}
          <button
            class={`btn ${saved ? '' : 'primary'}`}
            disabled={!okName}
            onClick={() => {
              if (saved && !confirm('Abandonner la partie en cours ?')) return;
              chooseProfile(name);
              onHost(null, currentName());
            }}
          >
            Créer une nouvelle partie
          </button>
        </div>
      )}

      {!linkCode && (
        <div class="card">
          <h2>S'entraîner</h2>
          <p class="muted small">Sur ce téléphone, sans équipes ni salle. Rien ne compte dans les stats.</p>
          <button class="btn" onClick={onTrain}>
            🏋️ Mode entraînement
          </button>
        </div>
      )}

      <CustomCards me={name} />
      <StatsTable rows={rankStats(computeStats(loadGames()))} highlight={[profileKey(name)]} />
    </div>
  );
}
