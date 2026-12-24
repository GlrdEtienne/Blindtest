// Choix de l'appareil Spotify qui joue le son.
// Règle : on ne prend jamais une enceinte sans que l'hôte l'ait choisie.

const KINDS = {
  smartphone: ['📱', 'Téléphone'],
  tablet: ['📱', 'Tablette'],
  computer: ['💻', 'Ordinateur'],
  speaker: ['🔊', 'Enceinte'],
  tv: ['📺', 'Télé'],
  castvideo: ['📺', 'Télé'],
  castaudio: ['🔊', 'Enceinte'],
  avr: ['🔊', 'Ampli'],
  stb: ['📺', 'Box télé'],
  audiodongle: ['🔊', 'Enceinte'],
  gameconsole: ['🎮', 'Console'],
  automobile: ['🚗', 'Voiture'],
};

export function deviceKind(type) {
  const [icon, label] = KINDS[String(type || '').toLowerCase()] || ['🎵', 'Appareil'];
  return { icon, label };
}

const isPhone = (d) => String(d.type).toLowerCase() === 'smartphone';

// Certains appareils sont listés par Spotify mais ne peuvent pas être pilotés.
export const isUsable = (d) => !!d.id && !d.is_restricted;

// Choix par défaut : le téléphone, même si une enceinte est active dans Spotify.
// Plusieurs téléphones : seulement celui qui est actif. Sinon null, l'hôte choisit.
export function defaultDevice(list) {
  const phones = list.filter((d) => isUsable(d) && isPhone(d));
  return phones.length === 1 ? phones[0] : phones.find((d) => d.is_active) || null;
}

// Retrouve l'appareil choisi. Spotify peut lui donner un nouvel identifiant.
export function findDevice(list, chosen) {
  if (!chosen?.id) return null;
  const usable = list.filter(isUsable);
  return (
    usable.find((d) => d.id === chosen.id) ||
    usable.find((d) => d.name === chosen.name && (!chosen.type || d.type === chosen.type)) ||
    null
  );
}
