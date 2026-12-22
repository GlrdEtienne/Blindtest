// Ajout et liste des cartes perso, sur l'accueil du jeu et dans la salle.

import { useState } from 'preact/hooks';
import { CARD_MAX, activeCards, loadCards, makeCard, mergeCards, saveCards } from './library.js';

// onChange(cartes modifiées) : pour les envoyer aux autres téléphones.
export function CustomCards({ me, onChange }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState(null);
  const [, setTick] = useState(0);
  const cards = activeCards(loadCards());

  const save = (card) => {
    saveCards(mergeCards(loadCards(), [card]));
    setTick((t) => t + 1);
    onChange?.([card]);
  };

  const add = (e) => {
    e.preventDefault();
    let card = makeCard(text, me);
    if (!card) return setMsg('Il faut au moins une lettre ou un chiffre.');
    // Carte supprimée puis rajoutée : l'ajout doit être plus récent que la suppression.
    const old = loadCards()[card.id];
    if (old) card = { ...card, at: Math.max(card.at, old.at + 1) };
    const existing = cards.find((c) => c.id === card.id);
    if (existing) return setMsg(`« ${existing.text} » est déjà dans la liste.`);
    save(card);
    setText('');
    setMsg(`« ${card.text} » ajoutée ✅`);
  };

  return (
    <div class="card">
      <h3>✍️ Nos cartes perso ({cards.length})</h3>
      <p class="muted small">Un pote, une private joke, un prof… Elles sont gardées et partagées avec tous ceux qui jouent avec toi.</p>
      <form class="search" onSubmit={add}>
        <input
          value={text}
          maxLength={CARD_MAX}
          onInput={(e) => setText(e.currentTarget.value)}
          placeholder="Mot à faire deviner"
          aria-label="Mot à faire deviner"
          autocomplete="off"
        />
        <button class="btn" disabled={!text.trim()}>
          Ajouter
        </button>
      </form>
      {msg && <p class="muted small" role="status">{msg}</p>}
      {cards.length > 0 && (
        <details>
          <summary class="muted small">Voir la liste (attention aux spoilers)</summary>
          {cards.map((c) => (
            <div class="row" key={c.id}>
              <span>
                {c.text} {c.by && <span class="muted small">par {c.by}</span>}
              </span>
              <button
                class="btn small ghost"
                onClick={() => {
                  if (!confirm(`Supprimer « ${c.text} » pour tout le monde ?`)) return;
                  // Toujours plus récent que l'ajout, même si l'horloge d'un téléphone avance.
                  save({ ...c, deleted: true, at: Math.max(Date.now(), c.at + 1) });
                  setMsg(null);
                }}
              >
                Supprimer
              </button>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
