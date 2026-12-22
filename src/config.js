// Client ID de l'appli Spotify développeur (pas secret, il peut être public).
// Il peut aussi être saisi dans l'écran de l'hôte (enregistré sur le téléphone).
export const DEFAULT_CLIENT_ID = '4e052857e7094d3f98a4ae489290f02f';

// Un préfixe par jeu : un même code ne peut pas mélanger deux jeux.
export const PEER_PREFIX = 'blindtest-glrd-';
export const TIMESUP_PREFIX = 'timesup-glrd-';

// eslint-disable-next-line no-undef
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
