// Écran d'un joueur : se connecte à la salle de l'hôte et répond.

import { useEffect, useRef, useState } from 'preact/hooks';
import { joinRoom } from './net.js';
import { APP_VERSION } from './config.js';
import { AnswerForm, BuzzAttempts, Countdown, RefreshButton, hardRefresh, Leaderboard, ProfileCard, RoundResults, Scoreboard, SearchPicker, TrackCard, useOnWake, useWakeLock } from './ui.jsx';
import { computePoints } from './scoring.js';
import { rememberProfile } from './people.js';

export function playerId() {
  let id = localStorage.getItem('bt.pid');
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
    localStorage.setItem('bt.pid', id);
  }
  return id;
}

export function Player({ code, name, onExit }) {
  const [state, setState] = useState(null);
  const [status, setStatus] = useState('Connexion…');
  const [endsAt, setEndsAt] = useState(0);
  const [buzzEndsAt, setBuzzEndsAt] = useState(0);
  const [versionMismatch, setVersionMismatch] = useState(false);
  const netRef = useRef(null);
  const searches = useRef(new Map());
  const pid = playerId();

  useWakeLock(true);

  useEffect(() => {
    const net = joinRoom(code, () => ({ pid, name, version: APP_VERSION }), {
      onStatus: setStatus,
      onMessage: (msg) => {
        if (msg.type === 'state') {
          // Version différente de l'hôte : on recharge une fois pour se mettre à jour
          // (on revient automatiquement dans la salle).
          if (msg.version && APP_VERSION !== 'dev' && msg.version !== APP_VERSION) {
            if (sessionStorage.getItem('bt.reloadedFor') !== msg.version) {
              sessionStorage.setItem('bt.reloadedFor', msg.version);
              hardRefresh();
              return;
            }
            setVersionMismatch(true);
          }
          setState(msg);
          if (msg.profile) rememberProfile(msg.profile);
          if (msg.remainingMs != null) setEndsAt(Date.now() + msg.remainingMs);
          if (msg.buzzRemainingMs != null) setBuzzEndsAt(Date.now() + msg.buzzRemainingMs);
        } else if (msg.type === 'searchResults') {
          const cb = searches.current.get(msg.id);
          searches.current.delete(msg.id);
          cb?.(msg);
        }
      },
    });
    netRef.current = net;
    return () => net.destroy();
  }, [code, name]);

  useOnWake(() => netRef.current?.wake());

  const search = (q) =>
    new Promise((resolve, reject) => {
      const id = Math.random().toString(36).slice(2);
      const timer = setTimeout(() => {
        searches.current.delete(id);
        reject(new Error("Pas de réponse de l'hôte, réessaie."));
      }, 10000);
      searches.current.set(id, (msg) => {
        clearTimeout(timer);
        msg.error ? reject(new Error(msg.error)) : resolve(msg.items);
      });
      netRef.current.send({ type: 'search', id, q });
    });

  const s = state;
  const meIsChooser = s?.chooserId === pid;
  const myGrade = s?.reveal?.grades?.[pid];

  return (
    <div class="screen">
      <header class="bar">
        <div>
          Salle <b class="code">{code}</b> · {name}
          {s && s.phase !== 'lobby' && s.totalRounds > 0 && (
            <span class="muted">
              {' '}
              · {s.roundNo}/{s.totalRounds}
            </span>
          )}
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
        <p class="status">
          Ton jeu n'est pas à la même version que celui de l'hôte. Ferme et rouvre l'appli, ou demande à l'hôte de recharger la sienne.
        </p>
      )}

      {!s && !status && <div class="card center">Chargement…</div>}

      {s?.phase === 'lobby' && (
        <>
          <div class="card center">
            <p class="big">🎶 Tu es dans la salle !</p>
            <p class="muted">L'hôte va lancer la partie ({s.mode === 'turns' ? 'Chacun son tour' : 'Classique'}).</p>
          </div>
          <ProfileCard profile={s.profile} name={name} />
          <Scoreboard players={s.players} me={pid} title="Joueurs" />
          <Leaderboard rows={s.leaderboard} highlight={s.profile ? [s.profile.key] : []} />
        </>
      )}

      {(s?.phase === 'loading' || s?.phase === 'between') && <div class="card center">Préparation du morceau…</div>}

      {s?.phase === 'picking' &&
        (meIsChooser ? (
          <SearchPicker
            onSearch={search}
            onPick={(track) => netRef.current.send({ type: 'pick', track })}
            randomButton={s.source === 'playlist'}
            hint={
              s.source === 'playlist'
                ? "Cherche dans la playlist de l'hôte (titre ou artiste), ou laisse le hasard proposer."
                : "Cherche dans tout Spotify. Choisis un morceau que les autres peuvent trouver !"
            }
          />
        ) : (
          <div class="card center">
            <p class="big">🎧 {s.chooserName} choisit un morceau…</p>
          </div>
        ))}

      {s?.phase === 'playing' && (
        <>
          <Countdown endsAt={endsAt} durationMs={s.durationMs} />
          {s.intro && <p class="muted small center">Mode Intro : seulement les 5 premières secondes 👂</p>}
          {s.mode === 'buzzer' && <BuzzAttempts attempts={s.attempts} />}
          {s.mode === 'buzzer' ? (
            s.blocked ? (
              <div class="card center">
                <p class="big">❌ Raté !</p>
                <p class="muted">Tu pourras rebuzzer dès qu'un autre joueur aura buzzé.</p>
              </div>
            ) : (
              <button
                class="buzzer"
                onPointerDown={() => {
                  navigator.vibrate?.(80);
                  netRef.current.send({ type: 'buzz' });
                }}
              >
                BUZZ
              </button>
            )
          ) : meIsChooser ? (
            <div class="card center">
              <p class="big">C'est ton morceau qui passe 😏</p>
              <p class="muted">Tu ne réponds pas sur ce tour.</p>
            </div>
          ) : (
            <AnswerForm key={s.roundNo} sent={s.myAnswer} onSubmit={(a) => netRef.current.send({ type: 'answer', ...a })} />
          )}
        </>
      )}

      {s?.phase === 'buzzed' && (
        <>
          <Countdown endsAt={buzzEndsAt} durationMs={10000} />
          {s.buzzerId === pid ? (
            <>
              <p class="buzzed-name center">🎤 À toi !</p>
              <AnswerForm key={s.buzzN} submitLabel="Envoyer ma réponse" onSubmit={(a) => netRef.current.send({ type: 'buzzAnswer', ...a })} />
            </>
          ) : (
            <div class="card center">
              <p class="buzzed-name">🔔 {s.buzzerName}</p>
              <p class="muted">a buzzé ! Réponse en cours d'écriture…</p>
            </div>
          )}
          <BuzzAttempts attempts={s.attempts} />
        </>
      )}

      {(s?.phase === 'reveal' || s?.phase === 'end') && s.reveal && (
        <>
          <div class="card center">
            <TrackCard track={s.reveal.track} />
            {myGrade && (
              <p class="big">
                +{computePoints(myGrade, s.reveal.durationMs).total} pts
              </p>
            )}
          </div>
          {s.phase === 'reveal' && <RoundResults reveal={s.reveal} players={s.players} me={pid} />}
        </>
      )}

      {s?.phase === 'end' && <h2 class="center">🏆 Partie terminée</h2>}

      {s && s.phase !== 'lobby' && <Scoreboard players={s.players} me={pid} title={s.phase === 'end' ? 'Classement final' : 'Classement'} />}
      {s?.phase === 'end' && (
        <>
          <ProfileCard profile={s.profile} name={name} />
          <Leaderboard rows={s.leaderboard} highlight={s.profile ? [s.profile.key] : []} />
        </>
      )}
    </div>
  );
}
