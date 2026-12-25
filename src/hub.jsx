// Accueil : on choisit son profil, puis un jeu.

import { useState } from 'preact/hooks';
import { chooseProfile, currentName, listPeople, statsFor } from './people.js';
import { profileKey } from './profiles.js';
import { RefreshButton } from './ui.jsx';

const GAMES = [
  { id: 'blindtest', icon: '🎵', name: 'Blindtest', text: 'Reconnais le morceau avant les autres' },
  { id: 'timesup', icon: '⏳', name: "Time's Up", text: 'Fais deviner un max de mots avant la fin du chrono' },
];

function Avatar({ name }) {
  const hue = [...profileKey(name)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span class="avatar" style={{ background: `hsl(${hue} 55% 42%)` }}>
      {name[0].toUpperCase()}
    </span>
  );
}

function Stat({ value, label }) {
  return (
    <div>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Profile({ name, onChange }) {
  const { blindtest: b, timesup: t } = statsFor(name);
  return (
    <div class="card">
      <div class="profile-head">
        <Avatar name={name} />
        <b class="big">{name}</b>
        <button class="btn small ghost" onClick={onChange}>
          Changer
        </button>
      </div>
      {b && (
        <>
          <h3>🎵 Blindtest</h3>
          <div class="stats">
            <Stat value={b.games} label="parties" />
            <Stat value={b.wins} label="victoires" />
            <Stat value={b.best} label="record" />
          </div>
        </>
      )}
      {t && (
        <>
          <h3>⏳ Time's Up</h3>
          <div class="stats">
            <Stat value={t.games} label="parties" />
            <Stat value={t.wins} label="victoires" />
            <Stat value={t.best} label="record en un tour" />
          </div>
        </>
      )}
      {!b && !t && <p class="muted small">Pas encore de stats : elles arrivent après ta première partie.</p>}
    </div>
  );
}

function ProfilePicker({ onPick }) {
  const [name, setName] = useState('');
  const people = listPeople();
  return (
    <div class="card">
      <h2>Qui es-tu ?</h2>
      {people.length > 0 && (
        <div class="people">
          {people.map((p) => (
            <button class="person" key={p.key} onClick={() => onPick(p.name)}>
              <Avatar name={p.name} />
              {p.name}
            </button>
          ))}
        </div>
      )}
      <form
        class="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (profileKey(name)) onPick(name);
        }}
      >
        <input
          value={name}
          maxLength={20}
          onInput={(e) => setName(e.currentTarget.value)}
          placeholder="Nouveau profil : ton prénom"
          aria-label="Nouveau profil : ton prénom"
          autocomplete="given-name"
        />
        <button class="btn" disabled={!profileKey(name)}>
          Créer
        </button>
      </form>
    </div>
  );
}

export function Hub({ onPlay }) {
  const [name, setName] = useState(currentName());
  const [picking, setPicking] = useState(!profileKey(currentName()));
  return (
    <div class="screen">
      <div class="home-refresh">
        <span />
        <RefreshButton />
      </div>
      <h1 class="logo">🎉 Soirée jeux</h1>
      {picking ? (
        <ProfilePicker
          onPick={(n) => {
            chooseProfile(n);
            setName(currentName());
            setPicking(false);
          }}
        />
      ) : (
        <Profile name={name} onChange={() => setPicking(true)} />
      )}
      {GAMES.map((g) => (
        <button class="game-button" key={g.id} disabled={picking} onClick={() => onPlay(g.id)}>
          <span class="game-icon">{g.icon}</span>
          <span>
            <b>{g.name}</b>
            <span class="muted small">{g.text}</span>
          </span>
        </button>
      ))}
      <p class="muted small center">
        {picking ? 'Choisis ton profil pour jouer.' : "Astuce : ajoute l'appli à l'écran d'accueil (Partager → « Sur l'écran d'accueil »)."}
      </p>
    </div>
  );
}
