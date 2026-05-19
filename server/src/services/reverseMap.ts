// Maps IGDB theme/genre/keyword names → Spotify genre search terms and audio feature targets.
// Used for the game → music recommendation direction.
//
// Genre strings use Spotify's artist genre tag format (lowercase, space-separated)
// NOT the recommendations API seed format (hyphenated). Spotify search matches
// `genre:` against artist profile tags, which look like "doom metal", "dark ambient", etc.

export interface AudioTarget {
  energy?: number;
  valence?: number;
  danceability?: number;
  acousticness?: number;
  instrumentalness?: number;
  tempo?: number; // normalized 0–1
}

interface ThemeMapping {
  genres: string[];   // Spotify artist genre tag strings (space-separated, lowercase)
  audio: AudioTarget;
}

// IGDB theme/genre/keyword name → { Spotify genre search terms, audio feature targets }
const THEME_MAPPINGS: Record<string, ThemeMapping> = {
  // ── IGDB themes ──────────────────────────────────────────────────
  'Warfare':         { genres: ['heavy metal', 'industrial', 'hardcore'],        audio: { energy: 0.80, valence: 0.30, tempo: 0.65, instrumentalness: 0.6 } },
  'Horror':          { genres: ['dark ambient', 'doom metal', 'gothic'],         audio: { energy: 0.35, valence: 0.15, tempo: 0.25, instrumentalness: 0.8 } },
  'Thriller':        { genres: ['industrial', 'dark ambient', 'post-punk'],      audio: { energy: 0.60, valence: 0.25, tempo: 0.55, instrumentalness: 0.65 } },
  'Mystery':         { genres: ['dark ambient', 'neoclassical', 'ambient'],      audio: { energy: 0.30, valence: 0.30, tempo: 0.30, instrumentalness: 0.85 } },
  'Survival':        { genres: ['industrial', 'post-rock', 'heavy metal'],       audio: { energy: 0.70, valence: 0.25, tempo: 0.60, instrumentalness: 0.55 } },
  'Stealth':         { genres: ['ambient', 'dark ambient', 'trip-hop'],          audio: { energy: 0.25, valence: 0.30, tempo: 0.25, instrumentalness: 0.90 } },
  'Party':           { genres: ['dance pop', 'edm', 'electro house'],            audio: { energy: 0.80, valence: 0.80, danceability: 0.85, instrumentalness: 0.2 } },
  'Comedy':          { genres: ['pop', 'indie pop', 'funk'],                     audio: { energy: 0.65, valence: 0.85, danceability: 0.70 } },
  'Kids':            { genres: ['pop', 'children\'s music','indie pop'],        audio: { energy: 0.55, valence: 0.85, tempo: 0.50 } },
  'Fantasy':         { genres: ['folk'],                                         audio: { energy: 0.60, valence: 0.60, instrumentalness: 0.80, tempo: 0.55 } },
  'Science Fiction': { genres: ['synthwave', 'synth-pop', 'ambient'],            audio: { energy: 0.60, valence: 0.50, acousticness: 0.10, instrumentalness: 0.70 } },
  'Open World':      { genres: ['ambient', 'post-rock', 'new age'],              audio: { energy: 0.50, valence: 0.60, instrumentalness: 0.75, tempo: 0.45 } },
  'Historical':      { genres: ['classical', 'neoclassical', 'baroque'],         audio: { energy: 0.45, valence: 0.55, acousticness: 0.70, instrumentalness: 0.85 } },
  'Sandbox':         { genres: ['ambient', 'indie', 'folk'],                     audio: { energy: 0.45, valence: 0.65, instrumentalness: 0.65, tempo: 0.40 } },
  'Business':        { genres: ['jazz', 'bossa nova', 'ambient'],                audio: { energy: 0.40, valence: 0.60, instrumentalness: 0.60, tempo: 0.40 } },
  'Drama':           { genres: ['singer-songwriter', 'indie', 'folk'],           audio: { energy: 0.40, valence: 0.40, instrumentalness: 0.30 } },
  'Educational':     { genres: ['ambient', 'classical', 'new age'],              audio: { energy: 0.30, valence: 0.60, instrumentalness: 0.80, tempo: 0.30 } },

  // ── IGDB targeted genres (ids: 7, 24, 34, 35, 10, 4) ─────────────
  'Music':           { genres: ['dance', 'dance pop', 'pop'],                    audio: { energy: 0.70, valence: 0.70, danceability: 0.85 } },
  'Racing':          { genres: ['drum and bass', 'hardstyle', 'electro'],        audio: { energy: 0.88, valence: 0.60, tempo: 0.90, instrumentalness: 0.55 } },
  'Fighting':        { genres: ['hip-hop', 'hard rock', 'power metal'],          audio: { energy: 0.85, valence: 0.45, tempo: 0.72, instrumentalness: 0.55 } },
  'Card & Board Game':  { genres: ['jazz', 'classical', 'orchestral'],           audio: { energy: 0.25, valence: 0.60, tempo: 0.25, instrumentalness: 0.80 } },
  'Visual Novel':    { genres: ['anime', 'j-pop', 'singer-songwriter'],          audio: { energy: 0.35, valence: 0.55, instrumentalness: 0.30 } },
  'Tactical':        { genres: ['dark ambient', 'ambient', 'classical'],         audio: { energy: 0.30, valence: 0.40, tempo: 0.25, instrumentalness: 0.85 } },

  // ── Common IGDB keywords ──────────────────────────────────────────
  'soulslike':            { genres: ['doom metal', 'dark ambient', 'post-rock'],    audio: { energy: 0.55, valence: 0.20, tempo: 0.40, instrumentalness: 0.80 } },
  'psychological horror': { genres: ['dark ambient', 'drone', 'noise'],             audio: { energy: 0.30, valence: 0.10, tempo: 0.20, instrumentalness: 0.90 } },
  'survival horror':      { genres: ['dark ambient', 'doom metal', 'ambient'],      audio: { energy: 0.35, valence: 0.15, tempo: 0.25, instrumentalness: 0.85 } },
  'dungeon crawler':      { genres: ['dungeon synth', 'heavy metal', 'dark folk'],   audio: { energy: 0.65, valence: 0.30, tempo: 0.55, instrumentalness: 0.70 } },
  'dark fantasy':         { genres: ['dungeon synth', 'doom metal', 'folk metal'],   audio: { energy: 0.60, valence: 0.25, tempo: 0.45, instrumentalness: 0.75 } },
  'bullet hell':          { genres: ['drum and bass', 'speedcore', 'electro'],       audio: { energy: 0.92, valence: 0.50, tempo: 0.95, instrumentalness: 0.70 } },
  'roguelike':            { genres: ['chiptune', 'synth-pop', 'indie'],              audio: { energy: 0.75, valence: 0.55, tempo: 0.70, instrumentalness: 0.65 } },
  'roguelite':            { genres: ['chiptune', 'synth-pop', 'indie'],              audio: { energy: 0.75, valence: 0.55, tempo: 0.70, instrumentalness: 0.65 } },
  'run and gun':          { genres: ['drum and bass', 'punk rock', 'hard rock'],     audio: { energy: 0.88, valence: 0.50, tempo: 0.80, instrumentalness: 0.65 } },
  'looter shooter':       { genres: ['industrial', 'hard rock', 'drum and bass'],   audio: { energy: 0.80, valence: 0.45, tempo: 0.70, instrumentalness: 0.60 } },
  'atmospheric':          { genres: ['ambient', 'post-rock', 'dark ambient'],        audio: { energy: 0.25, valence: 0.40, tempo: 0.20, instrumentalness: 0.90 } },
  'metroidvania':         { genres: ['post-rock', 'chiptune', 'ambient'],            audio: { energy: 0.60, valence: 0.45, tempo: 0.50, instrumentalness: 0.75 } },
  'walking simulator':    { genres: ['ambient', 'new age', 'post-rock'],            audio: { energy: 0.20, valence: 0.50, tempo: 0.15, instrumentalness: 0.95 } },
  'space opera':          { genres: ['orchestral', 'epic orchestral', 'ambient'],   audio: { energy: 0.65, valence: 0.55, instrumentalness: 0.80 } },
  'narrative':            { genres: ['singer-songwriter', 'indie', 'folk'],         audio: { energy: 0.40, valence: 0.55, instrumentalness: 0.30 } },
  'jrpg':                 { genres: ['anime', 'j-pop', 'j-rock'],                   audio: { energy: 0.55, valence: 0.60, instrumentalness: 0.60 } },
  'local co-op':          { genres: ['pop', 'funk', 'dance'],                       audio: { energy: 0.70, valence: 0.80, danceability: 0.75 } },
  'farming':              { genres: ['folk', 'indie folk', 'acoustic'],             audio: { energy: 0.35, valence: 0.75, acousticness: 0.75, tempo: 0.35 } },
  'cyberpunk':            { genres: ['synthwave', 'industrial', 'electro'],         audio: { energy: 0.75, valence: 0.40, acousticness: 0.05, instrumentalness: 0.60 } },
  'post-apocalyptic':     { genres: ['doom metal', 'dark ambient', 'industrial'],   audio: { energy: 0.55, valence: 0.20, instrumentalness: 0.70 } },
  'turn-based':           { genres: ['classical', 'ambient', 'neoclassical'],       audio: { energy: 0.30, valence: 0.50, tempo: 0.25, instrumentalness: 0.80 } },
  'tower defense':        { genres: ['chiptune', 'ambient', 'synth-pop'],           audio: { energy: 0.50, valence: 0.55, instrumentalness: 0.75 } },
  'city builder':         { genres: ['ambient', 'jazz', 'classical'],               audio: { energy: 0.35, valence: 0.65, instrumentalness: 0.70, tempo: 0.30 } },
};

const AUDIO_KEYS: Array<keyof AudioTarget> = [
  'energy', 'valence', 'danceability', 'acousticness', 'instrumentalness', 'tempo',
];

export interface GameInput {
  igdbId: number;
  name: string;
  rank: number;
  themes: string[];   // IGDB theme names
  genres: string[];   // IGDB genre names
  keywords: string[]; // IGDB keyword names
}

export interface ReverseMapResult {
  genreSeeds: string[];   // ranked Spotify genre search terms
  matchedTags: string[];  // IGDB theme/genre/keyword names that had a mapping
  audioTarget: AudioTarget;
}

// Builds a weighted reverse mapping from a ranked game list.
// Rank 1 = weight N, rank N = weight 1.  All three tag arrays are scored.
export function buildReverseMap(games: GameInput[]): ReverseMapResult {
  const n = games.length;
  if (n === 0) return { genreSeeds: [], matchedTags: [], audioTarget: {} };

  const genreWeights = new Map<string, number>();
  const tagWeights = new Map<string, number>();
  const audioSums: Record<string, number> = {};
  const audioCounts: Record<string, number> = {};

  for (const game of games) {
    const weight = (n - game.rank + 1); // rank 1 → n, rank n → 1
    const tags = [...game.themes, ...game.genres, ...game.keywords];

    for (const tag of tags) {
      const mapping = THEME_MAPPINGS[tag];
      if (!mapping) continue;

      tagWeights.set(tag, (tagWeights.get(tag) ?? 0) + weight);

      for (const genre of mapping.genres) {
        genreWeights.set(genre, (genreWeights.get(genre) ?? 0) + weight);
      }

      for (const key of AUDIO_KEYS) {
        const val = mapping.audio[key];
        if (val === undefined) continue;
        audioSums[key] = (audioSums[key] ?? 0) + val * weight;
        audioCounts[key] = (audioCounts[key] ?? 0) + weight;
      }
    }
  }

  const genreSeeds = [...genreWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([slug]) => slug);

  const matchedTags = [...tagWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag);

  const audioTarget: AudioTarget = {};
  for (const key of AUDIO_KEYS) {
    if (audioCounts[key]) {
      audioTarget[key] = audioSums[key] / audioCounts[key];
    }
  }

  return { genreSeeds, matchedTags, audioTarget };
}

// k-combinations helper (shared logic with IGDB tiered search)
export function combinations<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (k > arr.length) return [];
  const [first, ...rest] = arr;
  return [
    ...combinations(rest, k - 1).map(c => [first, ...c]),
    ...combinations(rest, k),
  ];
}
