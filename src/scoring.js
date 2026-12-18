// Barème et correction tolérante aux fautes.
// Titre 10, artiste principal 5, +2 par artiste en featuring,
// année exacte 5 (ou 2 à ±2 ans), bonus rapidité jusqu'à 10
// si le titre ou au moins un artiste est juste.

export const POINTS = {
  title: 10,
  main: 5,
  feat: 2,
  yearExact: 5,
  yearClose: 2,
  speedMax: 10,
};

export function normalize(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Enlève « (feat. X) », « - Remastered 2011 », « [Live] », etc.
export function cleanTitle(title) {
  return (title || '')
    .replace(/\s*[([].*?[)\]]/g, '')
    .replace(/\s+-\s+.*$/, '')
    .trim();
}

function stripArticles(s) {
  return s.replace(/^(the|le|la|les|l|a|an|un|une) /, '');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

function similar(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const sa = a.replace(/ /g, '');
  const sb = b.replace(/ /g, '');
  if (sa === sb) return true;
  const len = Math.max(sa.length, sb.length);
  // Tolérance : 1 faute jusqu'à 5 lettres, puis ~20 %.
  const allowed = len <= 3 ? 0 : len <= 5 ? 1 : Math.floor(len * 0.2);
  return levenshtein(sa, sb) <= allowed;
}

export function matchTitle(guess, title) {
  const g = stripArticles(normalize(cleanTitle(guess)));
  if (!g) return false;
  const candidates = [
    stripArticles(normalize(cleanTitle(title))),
    stripArticles(normalize(title)),
  ];
  return candidates.some((c) => similar(g, c));
}

// Découpe « Daft Punk feat. Pharrell & Nile Rodgers » en morceaux.
export function splitArtists(input) {
  return normalize(
    (input || '').replace(/\b(feat\.?|ft\.?|featuring|avec|with|x|vs\.?)\b/gi, ','),
  )
    .split(/\s*(?:\band\b|\bet\b)\s*/)
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function matchArtist(guessInput, artistName) {
  const target = stripArticles(normalize(artistName));
  if (!target) return false;
  const whole = normalize((guessInput || '').replace(/[,;/+]/g, ' '));
  // Nom complet présent tel quel dans la saisie (gère « Simon and Garfunkel »).
  if (` ${whole} `.includes(` ${target} `) || ` ${whole} `.includes(` ${normalize(artistName)} `)) {
    return true;
  }
  const raw = (guessInput || '').split(/[,;/+]|\s&\s/);
  const parts = [...splitArtists(guessInput), ...raw.map(normalize)];
  return parts.some((p) => similar(stripArticles(p), target));
}

export function releaseYear(track) {
  const d = track?.year ?? track?.album?.release_date;
  const y = parseInt(String(d || '').slice(0, 4), 10);
  return Number.isFinite(y) ? y : null;
}

// Correction automatique d'une réponse.
// track : { title, artists: [noms], year }
// answer : { title, artists, year, t } (t = ms depuis le début du morceau)
export function autoGrade(answer, track) {
  const res = { title: false, main: false, feats: 0, featsTotal: 0, year: null, t: answer?.t ?? null };
  if (!answer) return res;
  res.title = matchTitle(answer.title, track.title);
  const [main, ...feats] = track.artists || [];
  res.main = main ? matchArtist(answer.artists, main) : false;
  res.featsTotal = feats.length;
  res.feats = feats.filter((a) => matchArtist(answer.artists, a)).length;
  const gy = parseInt(answer.year, 10);
  if (track.year && Number.isFinite(gy)) {
    const diff = Math.abs(gy - track.year);
    res.year = diff === 0 ? 'exact' : diff <= 2 ? 'close' : null;
  }
  return res;
}

export function speedBonus(t, durationMs) {
  if (t == null || !durationMs) return 0;
  const ratio = Math.max(0, 1 - t / durationMs);
  return Math.round(POINTS.speedMax * ratio);
}

// Calcul des points à partir d'une correction (éventuellement modifiée par l'hôte).
export function computePoints(grade, durationMs) {
  if (!grade) return { total: 0, detail: {} };
  const detail = {
    title: grade.title ? POINTS.title : 0,
    main: grade.main ? POINTS.main : 0,
    feats: (grade.feats || 0) * POINTS.feat,
    year: grade.year === 'exact' ? POINTS.yearExact : grade.year === 'close' ? POINTS.yearClose : 0,
    speed: grade.title || grade.main || grade.feats > 0 ? speedBonus(grade.t, durationMs) : 0,
  };
  const total = Object.values(detail).reduce((a, b) => a + b, 0);
  return { total, detail };
}
