// The audio features we care about for game matching.
// Each is a 0–1 float from Spotify, except tempo (BPM) and loudness (dB).
const FEATURES = [
  'energy',          // 0=calm, 1=intense
  'valence',         // 0=dark/sad, 1=happy/upbeat
  'danceability',    // 0=still, 1=rhythmically complex
  'acousticness',    // 0=electronic, 1=acoustic
  'instrumentalness',// 0=vocals, 1=instrumental
  'tempo',           // BPM, typically 60–200
  'liveness',        // 0-1 value that defines how much "audience" was present
  'loudness',        // Loudness in dB, averaged across the whole track. usually between -60 <-> 0.
  'mode',            // 0=minor, 1=major per track; averaged → proportion of major-key tracks
  'speechiness',     // 0-1 value that defines how much speech/singing ratio is detected.
];

const STD_FEATURES = ['energy', 'valence', 'tempo', 'danceability', 'instrumentalness'] as const;

import type { TasteProfile } from '../../../shared/types.ts'
export type { TasteProfile }

// Normalize tempo into 0–1 range for easier comparison
// Using 60–200 BPM as the expected range
function normalizeTempo(bpm: number): number {
  return Math.min(Math.max((bpm - 60) / 140, 0), 1);
}

// Normalize loudness into 0-1 range for easier comparison
// Using -60-0 as the expected range
function normalizeLoudness(loudness: number) {
  return Math.min(1, Math.max(0, Math.abs(loudness) / 60))
}

// Build an averaged taste vector from a list of audio feature objects
export function buildTasteProfile(audioFeatures: any[]): TasteProfile {
  const valid = audioFeatures.filter(Boolean);

  if (valid.length === 0) {
    throw new Error('No valid audio features found');
  }

  const sums: Record<string, number> = Object.fromEntries(FEATURES.map(f => [f, 0]));

  for (const track of valid) {
    for (const feature of FEATURES) {
      sums[feature] += track[feature] ?? 0;
    }
  }

  const means: Record<string, number> = Object.fromEntries(
    FEATURES.map(f => [f, sums[f] / valid.length])
  );

  // Second pass: compute std dev for selected features (using raw means before normalization)
  const squaredDiffs: Record<string, number> = Object.fromEntries(STD_FEATURES.map(f => [f, 0]));
  for (const track of valid) {
    for (const f of STD_FEATURES) {
      const diff = (track[f] ?? 0) - means[f];
      squaredDiffs[f] += diff * diff;
    }
  }

  const profile: Partial<TasteProfile> = {
    energy: 0, valence: 0, danceability: 0,
    acousticness: 0, instrumentalness: 0, tempo: 0,
    tempoRaw: 0, trackCount: 0, liveness: 0,
    speechiness: 0,
    energyStd: 0, valenceStd: 0, tempoStd: 0,
    danceabilityStd: 0, instrumentalnessStd: 0,
  };

  const profileRaw = profile as Record<string, number>
  for (const feature of FEATURES) {
    const avg = means[feature];
    let value = avg;
    switch (feature) {
      case 'tempo': {
        value = normalizeTempo(avg);
        break;
      }
      case 'loudness': {
        value = normalizeLoudness(avg);
        break;
      }
      default:
        break
    }
    profileRaw[feature] = value;
  }

  profile.energyStd = Math.sqrt(squaredDiffs.energy / valid.length);
  profile.valenceStd = Math.sqrt(squaredDiffs.valence / valid.length);
  profile.tempoStd = normalizeTempo(Math.sqrt(squaredDiffs.tempo / valid.length) + 60);
  profile.danceabilityStd = Math.sqrt(squaredDiffs.danceability / valid.length);
  profile.instrumentalnessStd = Math.sqrt(squaredDiffs.instrumentalness / valid.length);

  profile.tempoRaw = means.tempo;
  profile.loudnessRaw = means.loudness;
  profile.trackCount = valid.length;

  return profile as TasteProfile;
}

// Human-readable labels for logging / future UI use
export function describeProfile(profile: TasteProfile) {
  return {
    energy:    profile.energy > 0.6 ? 'high energy' : profile.energy > 0.4 ? 'moderate energy' : 'low energy',
    valence:   profile.valence > 0.6 ? 'upbeat/positive' : profile.valence > 0.4 ? 'neutral' : 'dark/melancholic',
    danceability: profile.danceability > 0.6 ? 'rhythmic' : 'non-rhythmic',
    acousticness: profile.acousticness > 0.5 ? 'acoustic/organic' : 'electronic/produced',
    instrumentalness: profile.instrumentalness > 0.5 ? 'mostly instrumental' : 'vocal-heavy',
    tempo:     `~${Math.round(profile.tempoRaw)} BPM`,
    loudness: profile.loudnessRaw > 0.6 ? 'loud' : profile.loudnessRaw > 0.3 ? 'medium-loud' : 'quiet',
  };
}
