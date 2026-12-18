import { useEffect, useRef, useState } from 'preact/hooks';
import { POINTS, computePoints } from './scoring.js';

export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock;
    let stop = false;
    const req = async () => {
      try {
        if (document.visibilityState === 'visible' && !stop) lock = await navigator.wakeLock.request('screen');
      } catch {
        // pas grave
      }
    };
    req();
    const onVis = () => req();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release?.();
    };
  }, [active]);
}

export function useOnWake(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && ref.current();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onVis);
    };
  }, []);
}

export function Countdown({ endsAt, durationMs }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, endsAt - now);
  const pct = durationMs ? (left / durationMs) * 100 : 0;
  return (
    <div class="countdown">
      <div class="countdown-bar" style={{ width: `${pct}%` }} />
      <span>{Math.ceil(left / 1000)} s</span>
    </div>
  );
}

export function AnswerForm({ onSubmit, sent, submitLabel = 'Valider ma réponse' }) {
  const [title, setTitle] = useState('');
  const [artists, setArtists] = useState('');
  const [year, setYear] = useState('');
  if (sent) {
    return (
      <div class="card center">
        <div class="big">✅ Réponse envoyée</div>
        {sent.t != null && <p class="muted">en {(sent.t / 1000).toFixed(1)} s</p>}
        <p class="muted small">
          {sent.title || '—'} · {sent.artists || '—'} · {sent.year || '—'}
        </p>
      </div>
    );
  }
  const submit = (e) => {
    e.preventDefault();
    if (!title.trim() && !artists.trim() && !year.trim()) return;
    onSubmit({ title: title.trim(), artists: artists.trim(), year: year.trim() });
  };
  return (
    <form class="card answer" onSubmit={submit}>
      <label>
        Titre <span class="pts">{POINTS.title} pts</span>
        <input value={title} onInput={(e) => setTitle(e.currentTarget.value)} autocomplete="off" autocapitalize="off" spellcheck={false} />
      </label>
      <label>
        Artiste(s) <span class="pts">{POINTS.main} + {POINTS.feat}/feat</span>
        <input
          value={artists}
          onInput={(e) => setArtists(e.currentTarget.value)}
          placeholder="ex : Daft Punk, Pharrell"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
        />
      </label>
      <label>
        Année <span class="pts">{POINTS.yearExact} ou {POINTS.yearClose} à ±2</span>
        <input value={year} onInput={(e) => setYear(e.currentTarget.value.replace(/\D/g, '').slice(0, 4))} inputmode="numeric" placeholder="ex : 2013" />
      </label>
      <button class="btn primary" type="submit">{submitLabel}</button>
      {submitLabel === 'Valider ma réponse' && <p class="muted small">Une seule réponse par morceau : plus tu réponds vite, plus tu gagnes de bonus (jusqu'à {POINTS.speedMax} pts).</p>}
    </form>
  );
}

export function TrackCard({ track }) {
  if (!track) return null;
  return (
    <div class="track">
      {track.cover && <img src={track.cover} alt="" />}
      <div>
        <div class="track-title">{track.title}</div>
        <div class="track-artists">{track.artists.join(', ')}</div>
        <div class="muted">{track.year || 'année inconnue'}</div>
      </div>
    </div>
  );
}

export function gradeSummary(grade) {
  if (!grade) return 'pas de réponse';
  const bits = [];
  if (grade.title) bits.push('titre');
  if (grade.main) bits.push('artiste');
  if (grade.feats) bits.push(`${grade.feats} feat`);
  if (grade.year === 'exact') bits.push('année');
  if (grade.year === 'close') bits.push('année ±2');
  return bits.length ? bits.join(' + ') : 'rien de bon';
}

export function RoundResults({ reveal, players, me }) {
  const rows = players
    .filter((p) => reveal.grades[p.pid] !== undefined)
    .map((p) => ({ p, g: reveal.grades[p.pid], ans: reveal.answers[p.pid], pts: computePoints(reveal.grades[p.pid], reveal.durationMs).total }))
    .sort((a, b) => b.pts - a.pts);
  return (
    <div class="card">
      <h3>Résultats du morceau {reveal.validated ? '' : <span class="muted small">(en cours de vérification par l'hôte)</span>}</h3>
      {rows.length === 0 && <p class="muted">Personne n'a trouvé ce morceau.</p>}
      {rows.map(({ p, g, ans, pts }) => (
        <div class={`row ${p.pid === me ? 'me' : ''}`} key={p.pid}>
          <div>
            <b>{p.name}</b>
            <div class="muted small">
              {ans ? `« ${ans.title || '—'} » · ${ans.artists || '—'} · ${ans.year || '—'}` : 'pas de réponse'}
            </div>
            <div class="small">{gradeSummary(g)}</div>
          </div>
          <div class="score">+{pts}</div>
        </div>
      ))}
    </div>
  );
}

export function Scoreboard({ players, me, title = 'Classement' }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return (
    <div class="card">
      <h3>{title}</h3>
      {sorted.map((p, i) => (
        <div class={`row ${p.pid === me ? 'me' : ''}`} key={p.pid}>
          <div>
            <span class="rank">{i + 1}</span> {p.name}
            {p.connected === false && <span class="muted small"> (déconnecté)</span>}
            {p.answered && <span class="small"> ✅</span>}
          </div>
          <div class="score">{p.score}</div>
        </div>
      ))}
    </div>
  );
}

export const RANDOM_QUERY = '*hasard*';

export function SearchPicker({ onSearch, onPick, hint, randomButton }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [chosen, setChosen] = useState(null);
  const search = async (e, query = q.trim()) => {
    e?.preventDefault();
    if (!query) return;
    setBusy(true);
    setErr(null);
    try {
      setItems(await onSearch(query));
    } catch (ex) {
      setErr(ex.message || 'Recherche impossible');
    }
    setBusy(false);
  };
  if (chosen) {
    return (
      <div class="card center">
        <p>Tu as choisi :</p>
        <TrackCard track={chosen} />
        <p class="muted">Lancement…</p>
      </div>
    );
  }
  return (
    <div class="card">
      <h3>À toi de choisir un morceau 🎧</h3>
      {hint && <p class="muted small">{hint}</p>}
      <form class="search" onSubmit={search}>
        <input value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Titre, artiste…" autocomplete="off" />
        <button class="btn" disabled={busy}>
          {busy ? '…' : 'Chercher'}
        </button>
      </form>
      {randomButton && (
        <button class="btn small ghost" disabled={busy} onClick={() => search(null, RANDOM_QUERY)}>
          🎲 Me proposer 10 morceaux au hasard
        </button>
      )}
      {err && <p class="error">{err}</p>}
      {items && items.length === 0 && <p class="muted">Aucun résultat.</p>}
      {items?.map((t) => (
        <button
          class="result"
          key={t.id}
          onClick={() => {
            if (confirm(`Faire deviner « ${t.title} » de ${t.artists.join(', ')} ?`)) {
              setChosen(t);
              onPick(t);
            }
          }}
        >
          {t.cover && <img src={t.cover} alt="" />}
          <div>
            <div>{t.title}</div>
            <div class="muted small">
              {t.artists.join(', ')} · {t.year}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

export function ProfileCard({ profile, name }) {
  if (!profile) {
    return (
      <div class="card center">
        <p class="small muted">Nouveau profil : tes scores seront gardés pour les prochaines parties tant que tu joues sous le prénom « {name} ».</p>
      </div>
    );
  }
  const avg = profile.games ? Math.round(profile.points / profile.games) : 0;
  return (
    <div class="card">
      <h3>Ton profil</h3>
      <div class="stats">
        <div><b>{profile.games}</b><span>parties</span></div>
        <div><b>{profile.wins}</b><span>victoires</span></div>
        <div><b>{profile.podiums}</b><span>podiums</span></div>
        <div><b>{avg}</b><span>pts / partie</span></div>
        <div><b>{profile.best}</b><span>record</span></div>
        <div><b>{profile.titles}</b><span>titres trouvés</span></div>
      </div>
    </div>
  );
}

export function Leaderboard({ rows, highlight = [] }) {
  if (!rows?.length) return null;
  return (
    <div class="card">
      <h3>🏆 Palmarès de toutes les parties</h3>
      <table class="lb">
        <thead>
          <tr>
            <th></th>
            <th>Joueur</th>
            <th title="Victoires">🥇</th>
            <th title="Parties">Parties</th>
            <th title="Points en moyenne par partie">Moy.</th>
            <th title="Meilleur score sur une partie">Record</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={p.key} class={highlight.includes(p.key) ? 'me' : ''}>
              <td class="muted">{i + 1}</td>
              <td>{p.name}</td>
              <td>{p.wins}</td>
              <td>{p.games}</td>
              <td>{p.games ? Math.round(p.points / p.games) : 0}</td>
              <td>{p.best}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BuzzAttempts({ attempts }) {
  if (!attempts?.length) return null;
  return (
    <div class="card">
      <h3>Mauvaises réponses</h3>
      {attempts.map((a, i) => (
        <div class="small" key={i}>
          ❌ <b>{a.name}</b> :{' '}
          {a.timeout || !a.answer
            ? 'trop lent'
            : `« ${a.answer.title || '—'} » · ${a.answer.artists || '—'}${a.answer.year ? ` · ${a.answer.year}` : ''}`}
        </div>
      ))}
    </div>
  );
}

// Vide le cache de l'appli et recharge la dernière version du jeu.
// La partie en cours n'est pas perdue : le joueur revient dans sa salle,
// l'hôte la retrouve avec « Reprendre la partie ».
export async function hardRefresh() {
  try {
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    await Promise.all(regs.map((r) => r.unregister()));
  } catch {
    // on recharge quand même
  }
  const url = new URL(location.href);
  url.searchParams.set('v', Date.now());
  location.replace(url.toString());
}

export function RefreshButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      class="btn small ghost"
      title="Mettre à jour le jeu (vide le cache)"
      aria-label="Mettre à jour le jeu"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        hardRefresh();
      }}
    >
      {busy ? '…' : '🔄'}
    </button>
  );
}
