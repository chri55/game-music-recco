# Architecture: Game Music Recommender

A bidirectional music ↔ game recommender. Analyzes a user's Spotify listening profile and recommends games that match their musical vibe, with a secondary mode where a specific playlist or album is used as the taste source instead of top tracks.

---

## Table of Contents

1. [Monorepo structure](#1-monorepo-structure)
2. [Technology choices](#2-technology-choices)
3. [Data flow](#3-data-flow)
4. [Audio features & the TasteProfile](#4-audio-features--the-tasteprofile)
5. [Scoring system](#5-scoring-system)
   - [IGDB genre scorers](#igdb-genre-scorers)
   - [IGDB theme scorers](#igdb-theme-scorers)
   - [IGDB keyword scorers](#igdb-keyword-scorers)
   - [RAWG genre scorers](#rawg-genre-scorers)
   - [RAWG tag scorers](#rawg-tag-scorers)
6. [IGDB search strategy](#6-igdb-search-strategy)
7. [RAWG search strategy](#7-rawg-search-strategy)
8. [Merge & ranking](#8-merge--ranking)
9. [Bayesian rating](#9-bayesian-rating)
10. [Session & auth](#10-session--auth)
11. [API reference](#11-api-reference)
12. [Key files](#12-key-files)
13. [Phase roadmap](#13-phase-roadmap)

---

## 1. Monorepo structure

```
game-music-rec/
├── client/          # React 18 + Vite frontend
├── server/          # Node.js + Express backend
├── shared/          # TypeScript types shared by both
└── package.json     # pnpm workspaces root
```

**Why a monorepo?** The `shared/` workspace lets the `TasteProfile`, `GameResult`, and every API response shape be defined once and imported by both client and server. Without it, a field rename would silently break the client — with it, TypeScript catches it at compile time.

---

## 2. Technology choices

| Layer | Choice | Justification |
|---|---|---|
| Package manager | pnpm workspaces | Native monorepo support; faster installs via content-addressable store |
| Backend runtime | Node.js (ESM) | Native `fetch`, `import`, and top-level `await`; no transpile step for the server |
| Backend framework | Express 4 | Minimal, stable, well-understood; no need for a heavier framework at this scale |
| Session store | `session-file-store` | Keeps Spotify tokens server-side (frontend never sees them); no database required until Phase 5 |
| Frontend framework | React 18 | Component model fits the filter sidebar + card grid pattern well |
| Routing | Wouter | ~3 KB vs React Router's ~50 KB; the app has 4 routes |
| State / data fetching | RTK Query (Redux Toolkit) | Automatic caching and loading states without hand-rolling fetch logic; deduplicates concurrent requests |
| Bundler | Vite | Sub-second HMR during development; native ESM in dev mode |
| Styling | CSS Modules | Zero runtime cost; scoped class names with no framework dependency |
| Game DB (primary) | IGDB | Structured themes, genres, and keyword taxonomy (IDs); richer semantic data than RAWG |
| Game DB (secondary) | RAWG | Broader coverage, Metacritic integration, large tag corpus; complements IGDB |
| Audio features | ReccoBeats | Batch audio feature extraction (up to 40 IDs/request); drop-in replacement for Spotify's now-deprecated audio features endpoint |
| TypeScript | Throughout | Single language across the stack; shared types enforce API contracts |

---

## 3. Data flow

```
┌──────────────────────────────────────────────────────────────────────┐
│  Browser                                                             │
│  ┌─────────────────────┐    ┌─────────────────────────────────────┐  │
│  │ GameRecommendations │    │ PlaylistRecommendations             │  │
│  │ (top Spotify tracks)│    │ (Spotify playlist or album URL)     │  │
│  └──────────┬──────────┘    └──────────────────┬──────────────────┘  │
│             └──────────────────────────────────┘                     │
│                    GET /api/v1/recommend/games                        │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
                    ┌───────────▼───────────┐
                    │  recommend.ts (router) │
                    └───────────┬───────────┘
                                │
              ┌─────────────────┼─────────────────┐
              ▼                 ▼                  ▼
     Spotify Web API     ReccoBeats API      Session cache
     getTopTracks()      getAudioFeatures()  (avoids re-fetching
     getPlaylistTracks() (batch, ≤40 IDs)    on filter changes)
     getAlbumTracks()
              │
              └──────────────────────────────────────┐
                                                     ▼
                                          buildTasteProfile()
                                          (average + std dev
                                           across all tracks)
                                                     │
                              ┌──────────────────────┼──────────────────────┐
                              ▼                                             ▼
                   mapToIgdbParams()                            mapToRawgParams()
                   top 3 themes+genres                          top 2 genres + 2 tags
                   + top 3 keywords                             (RAWG-specific taxonomy)
                              │                                             │
                              ▼                                             ▼
                    igdb.searchGames()                         rawg.searchGames()
                    tiered WHERE queries                        /games?genres=&tags=
                    (all 3 → any 2 → any 1)                    ordering=-rating
                              │                                             │
                              └──────────────────────┬──────────────────────┘
                                                     ▼
                                          Deduplicate + sort:
                                          1. theme/keyword match count ↓
                                          2. Bayesian popularity score ↓
                                                     │
                                                     ▼
                                          JSON response → browser
```

---

## 4. Audio features & the TasteProfile

The `TasteProfile` is a vector of averaged audio features across all input tracks. Tempo and loudness are normalized to `[0, 1]` so all scorers work on a uniform scale.

| Feature | Raw range | Stored as | Meaning |
|---|---|---|---|
| `energy` | 0–1 | mean | Intensity and activity |
| `valence` | 0–1 | mean | Musical positivity (1 = happy, 0 = dark) |
| `danceability` | 0–1 | mean | Rhythmic regularity and beat strength |
| `acousticness` | 0–1 | mean | Acoustic vs electronic production |
| `instrumentalness` | 0–1 | mean | Absence of vocals |
| `tempo` | 60–200 BPM | normalized `(BPM - 60) / 140` → 0–1 | Track speed |
| `tempoRaw` | BPM | raw BPM | Human-readable display |
| `mode` | 0 or 1 per track | averaged proportion | Major-key proportion across tracks |
| `speechiness` | 0–1 | mean | Spoken word vs singing |
| `liveness` | 0–1 | mean | Live performance presence |
| `loudness` | −60–0 dB | `|dB| / 60` → 0–1 | Perceived loudness |
| `loudnessRaw` | dB | raw dB | Human-readable display |
| `energyStd` | — | std dev of energy | Variety in intensity across tracks |
| `valenceStd` | — | std dev of valence | Emotional range across tracks |
| `tempoStd` | — | normalized std dev | Tempo variety |
| `danceabilityStd` | — | std dev | Rhythmic consistency |
| `instrumentalnessStd` | — | std dev | Vocal consistency |
| `trackCount` | — | integer | Number of tracks analyzed |

**Standard deviations** matter because they signal *variety* in the user's taste. A high `energyStd` means the user listens to both calm and intense music — that variety maps well to open-world or RPG games with shifting emotional registers.

**Session caching**: the full audio feature fetch is cached in the Express session keyed by `top:{timeRange}` or `{type}:{spotifyId}`. Changing filter options (platforms, date range) re-uses cached audio data and only re-runs the scoring and search logic.

---

## 5. Scoring system

Every scorer is a pure function `(profile: TasteProfile) => number`. Higher scores mean the feature is more relevant to this user's taste. Scorers are ranked, and the top N are used as IGDB/RAWG query parameters.

The scorer formulas were derived from first-principles intuition about what audio characteristics correlate with what gameplay qualities, then iteratively tuned using the `/dev/tune` tool.

### IGDB genre scorers

Genres are broad IGDB taxonomic categories. The targeted subset (`Music`, `Racing`, `Fighting`, `Tactical`, `Card & Board Game`, `Visual Novel`) competes in the same ranked pool as themes, because they carry enough musical signal to be worth querying directly.

| Genre | IGDB ID | Formula | Rationale |
|---|---|---|---|
| RPG | 12 | `energyStd×1.5 + valenceStd×1.0 + instrumentalness×0.5 + (1−speechiness)×0.5` | RPGs reward emotional range and instrumental depth; high std dev = willingness to sit through long, varied journeys |
| Adventure | 31 | `valenceStd×1.0 + energyStd×0.8 + valence×0.5 + instrumentalness×0.3` | Broad genre; favors emotional variety and positive/exploratory affect |
| Hack and slash | 25 | `energy×1.0 + instrumentalness×1.0 − energyStd×0.8` | Demands consistent high energy; penalizes variety (you want a relentless flow) |
| Music | 7 | `danceability×1.2 + tempo×0.5 − energyStd×0.8 − danceabilityStd×0.5` | Rhythm game correlation: consistent beat and danceability, not chaotic energy |
| Shooter | 5 | `energy×1.2 + tempo×0.8 − energyStd×0.3` | Fast-paced; high energy + tempo; some consistency preferred |
| Racing | 10 | `tempo×1.5 + energy×0.5 − energyStd×0.3` | Tempo is the primary signal; speed above all else |
| Fighting | 4 | `energy×1.3 + tempo×0.5 + instrumentalness×0.2` | Pure aggression; energy-dominant, some tempo signal |
| Indie | 32 | `acousticness×1.2 + valenceStd×0.5 + (1−instrumentalness)×0.3` | Indie games skew acoustic/lo-fi and emotionally personal; vocal-leaning |
| Puzzle | 9 | `(1−energy)×1.5 + (1−tempo)×0.5 + instrumentalness×0.3` | Calm, slow, focused; energy inversion is the primary signal |
| Strategy | 15 | `(1−energy)×0.8 + (1−tempo)×1.2 + instrumentalness×0.5` | Deliberate and methodical; low tempo is most predictive |
| Simulator | 13 | `(1−tempo)×0.8 + (1−danceability)×0.8 + instrumentalness×0.4` | Relaxed pace, non-rhythmic, often ambient |
| Real Time Strategy | 11 | `(1−tempo)×0.5 + (1−valence)×0.5 + instrumentalness×0.5 + energyStd×0.3` | Strategic tension; darker mood than pure strategy |
| Card & Board Game | 35 | `(1−energy)×1.0 + (1−tempo)×0.8 + (1−energyStd)×0.6 + instrumentalness×0.3` | Very calm, very consistent; penalizes energy variety |
| Visual Novel | 34 | `(1−instrumentalness)×0.6 + valenceStd×0.8 + (1−energy)×0.4 − danceability×0.5` | Story-driven with strong vocals; emotional range; non-rhythmic |
| Tactical | 24 | `(1−tempo)×1.0 + (1−energy)×0.8 + instrumentalness×0.8` | Slow, quiet, deliberate — the inverse of action |

### IGDB theme scorers

Themes describe the emotional/aesthetic tone of a game rather than its mechanics. They are the primary query vehicle because they map more directly to how music *feels* than what it sounds like structurally.

| Theme | IGDB ID | Formula | Rationale |
|---|---|---|---|
| Action | 1 | `energy×1.5 + tempo×0.5 − energyStd×0.3` | Action = high consistent energy; similar to Shooter/Racing but broader |
| Warfare | 39 | `(1−valence)×1.2 + energy×0.5 + (1−mode)×0.5 − danceability×0.5` | Dark, intense, minor-key; not danceable |
| Horror | 19 | `(1−valence)×1.5 + (1−mode)×0.8 + instrumentalness×0.5 − energy×0.2` | Maximum darkness: low valence + minor key + ambient/instrumental; slight energy penalty (horror is tense, not exciting) |
| Thriller | 20 | `(1−valence)×1.2 + energy×0.5 + (1−mode)×0.3` | Like Horror but with more energetic tension |
| Mystery | 43 | `(1−valence)×1.0 + instrumentalness×1.0 + (1−energy)×0.5 + (1−mode)×0.7 − max(0, mode−0.45)×1.5 − danceability×0.8` | Quiet and dark; strong major-mode penalty to avoid cheerful mystery; non-danceable |
| Survival | 21 | `(1−valence)×0.8 + energy×0.8 + energyStd×0.5` | Tension + activity + unpredictability; different from horror (more physical) |
| Stealth | 23 | `(1−energy)×1.5 + instrumentalness×1.0 + (1−valence)×0.3 + (1−mode)×0.6 − max(0, mode−0.45)×1.5 − danceability×1.0` | Quiet, ambient, dark; danceability penalized heavily (stealth requires stillness) |
| Party | 40 | `danceability×1.0 + valence×0.7 + energy×0.3 − instrumentalness×0.5` | Primarily rhythmic and happy; vocal presence expected |
| Comedy | 27 | `valence×1.5 + danceability×0.5 + mode×0.3 − instrumentalness×0.3` | Maximum positivity; major key; prefers vocals |
| Kids | 35 | `valence×0.8 + mode×0.4 + danceability×0.2 − instrumentalness×0.5` | Upbeat and approachable; softer signal than Comedy |
| Fantasy | 17 | `instrumentalness×1.2 + energyStd×0.8 + (1−speechiness)×0.5 + mode×0.3` | Epic/orchestral; instrumental; varied energy for world-spanning adventure |
| Science Fiction | 18 | `(1−acousticness)×0.8 + energy×0.5 + instrumentalness×1.0 + (1−speechiness)×0.3` | Electronic production; synthetic; instrumental; forward-moving |
| Open World | 38 | `energyStd×1.2 + valenceStd×0.8 + instrumentalness×0.8 + (1−danceability)×0.3` | Variety is the signal — open world games have shifting moods; non-rhythmic exploration |
| Historical | 22 | `acousticness×1.0 + instrumentalness×0.8 + (1−tempo)×0.5 + (1−energyStd)×0.3` | Acoustic, orchestral, deliberate; consistent mood |
| Sandbox | 33 | `instrumentalness×0.8 + energyStd×0.5 + (1−tempo)×0.5 + valence×0.3` | Creative freedom; mixed energy (you do what you want); non-frenetic |
| Business | 28 | `(1−energyStd)×0.4 + (1−valenceStd)×0.4 + (1−tempo)×0.3 + instrumentalness×0.2` | Background-music listeners; consistent, calm, no strong signal — a filler match |
| Drama | 31 | `valenceStd×1.2 + energyStd×0.6 + (1−instrumentalness)×0.4` | Emotionally varied; story-driven with vocals |
| Educational | 34 | `(1−energy)×1.0 + instrumentalness×0.8 + (1−tempo)×0.5 + (1−speechiness)×0.3` | Calm, ambient, focused; not distracting |

### IGDB keyword scorers

Keywords are specific subgenre labels from IGDB's community taxonomy. They allow fine-grained matching beyond the coarse theme/genre system.

| Keyword | IGDB ID | Formula | Rationale |
|---|---|---|---|
| soulslike | 17326 | `(1−valence)×1.2 + instrumentalness×0.8 + energyStd×0.5` | Dark and atmospheric with variety; not pure horror (has combat) |
| psychological horror | 131 | `(1−valence)×1.5 + instrumentalness×0.8 + (1−mode)×0.5 + (1−energy)×0.3` | The darkest category; ambient, minor, oppressive |
| survival horror | 1836 | `(1−valence)×1.2 + (1−energy)×0.8 + instrumentalness×0.5` | Tense but quieter than action horror; energy inverted vs survival theme |
| dungeon crawler | 2228 | `(1−valence)×1.0 + energy×0.8 + instrumentalness×0.3` | Dark but active; combat-forward |
| dark fantasy | 537 | `instrumentalness×1.2 + (1−valence)×0.8 + (1−mode)×0.5 + energyStd×0.3` | Instrumental + dark + some variety |
| bullet hell | 911 | `energy×1.5 + tempo×1.0 − energyStd×1.0` | Maximum speed and consistency; chaos in gameplay, not in music variety |
| roguelike | 416 | `energy×1.0 + tempo×1.0 − energyStd×0.3` | Fast runs; some consistency preferred |
| roguelite | 17292 | `energy×1.0 + tempo×1.0 − energyStd×0.3` | Same as roguelike (distinction is mechanical, not musical) |
| run and gun | 660 | `energy×1.2 + tempo×0.8 − energyStd×0.5` | High energy, fast, more consistent than roguelike |
| looter shooter | 26519 | `energy×1.2 + tempo×0.5 + energyStd×0.3` | Grind-loop energy; some variety tolerated |
| atmospheric | 1697 | `instrumentalness×1.5 + (1−energy)×0.8 + (1−tempo)×0.5` | Pure ambient signal; instrumental and slow |
| metroidvania | 477 | `instrumentalness×1.2 + (1−tempo)×0.5 + energyStd×0.5` | Exploration + atmosphere; varied energy (different zone feels) |
| walking simulator | 1493 | `(1−energy)×1.5 + instrumentalness×1.0 + (1−tempo)×0.5` | Maximally calm; pure ambient listeners |
| space opera | 19113 | `instrumentalness×1.0 + energyStd×0.8 + (1−speechiness)×0.5` | Epic instrumental scores; varied energy for vast scale |
| narrative | 17268 | `valenceStd×1.0 + (1−instrumentalness)×0.5 + energyStd×0.3` | Story-driven = emotional range + vocals |
| jrpg | 521 | `energyStd×1.0 + valenceStd×0.8 + (1−speechiness)×0.5` | Long journeys with tonal shifts; orchestral/instrumental |
| local co-op | 1635 | `valence×1.5 + danceability×0.5` | Social and fun; simplest scorer — pure positivity |
| farming | 1103 | `valence×1.2 + acousticness×0.8 + (1−tempo)×0.5` | Cozy and acoustic; slow and warm |
| cyberpunk | 103 | `(1−acousticness)×1.5 + energy×0.8 + (1−mode)×0.3` | Electronic production is the clearest signal; energetic, slightly dark |
| post-apocalyptic | 69 | `(1−valence)×1.0 + instrumentalness×0.8 + (1−mode)×0.5` | Dark and ambient; world has ended |
| turn-based | 415 | `(1−tempo)×1.0 + (1−energy)×0.8 + instrumentalness×0.5` | Slow and deliberate; mirrors Strategy genre |
| tower defense | 77 | `(1−energy)×0.8 + (1−tempo)×0.8 + instrumentalness×0.8` | Calm management; instrumental background music listeners |
| city builder | 3533 | `valence×0.8 + instrumentalness×0.5 + (1−energyStd)×0.5 + (1−tempo)×0.3` | Positive and consistent; building is a calm, constructive activity |

### RAWG genre scorers

RAWG uses a simpler slug-based taxonomy with no IDs. The top 2 genres are selected.

| Genre slug | Formula | Rationale |
|---|---|---|
| `action` | `energy×1.5 + tempo×0.5` | Energy is the primary action signal |
| `shooter` | `energy×1.2 + tempo×0.8` | Faster bias than generic action |
| `racing` | `tempo×1.5 + energy×0.5` | Tempo dominant |
| `casual` | `danceability×1.0 + valence×0.5` | Light and rhythmic |
| `indie` | `acousticness×1.5` | Acoustic = indie aesthetic |
| `adventure` | `valence×0.5 + instrumentalness×0.5` | Balanced; broad genre |
| `puzzle` | `(1−energy)×1.5 + (1−tempo)×0.5` | Calm and slow |
| `strategy` | `(1−energy)×0.8 + (1−tempo)×1.2` | Deliberate; low tempo primary |
| `rpg` | `(1−tempo)×1.5 + (1−energy)×0.5` | Long-form; slow burn |
| `simulation` | `(1−tempo)×0.8 + (1−danceability)×0.8` | Relaxed and non-rhythmic |

### RAWG tag scorers

Tags supplement genres with mood/style modifiers. The top 2 tags are selected.

| Tag slug | Formula | Rationale |
|---|---|---|
| `horror` | `(1−valence)×2.0` | Strongest single-feature signal in the system |
| `dark` | `(1−valence)×1.5` | Softer version of horror |
| `atmospheric` | `(1−valence)×0.8 + (1−energy)×0.8` | Calm + dark |
| `roguelike` | `tempo×1.2 + energy×0.5` | Fast-paced loop |
| `turn-based` | `(1−tempo)×1.5` | Single-feature: slow = deliberate |
| `hack-and-slash` | `energy×1.5 + danceability×0.5` | Physical and rhythmic aggression |
| `rhythm` | `danceability×2.0` | Strongest single-feature signal for positive side |
| `exploration` | `(1−danceability)×1.0 + instrumentalness×0.5` | Non-rhythmic wandering; ambient |
| `walking-simulator` | `instrumentalness×1.0 + (1−energy)×0.5` | Calm, ambient, minimal |

---

## 6. IGDB search strategy

IGDB supports Apicalypse queries with boolean logic. The system uses a tiered approach to ensure results are always returned even when the taste profile is unusual.

Given 3 selected items (up to 3 from the combined theme + targeted-genre pool, plus 3 keywords queried separately):

```
Tier 1 (most specific):  all 3 items AND'd
                         themes=(A) & themes=(B) & genres=(C)

Tier 2:                  any 2-of-3 combination OR'd
                         (themes=(A) & themes=(B)) | (themes=(A) & genres=(C)) | ...

Tier 3 (broadest):       any single item, grouped by field
                         themes=(A,B) | genres=(C)
```

Each tier fetches `needed + 5` results to absorb cross-tier duplicates. Results are deduplicated by IGDB game ID across tiers. All queries filter by:
- `platforms = (...)` — the selected platform IDs (or all known platforms if none selected)
- `total_rating_count >= 10` — minimum review threshold, eliminates obscure shovelware
- `game_type = (0,2,4,8,9,10,11)` — main games, expansions, remasters, ports; excludes DLC, mods, bundles
- `first_release_date >= / <=` — date window if provided
- `sort total_rating_count desc` — within each tier, more-reviewed games come first

Keyword IDs are queried independently in a parallel `keywords = (id1,id2,id3)` clause rather than mixed into the tiered pool (keyword IDs are not valid in the `themes=` or `genres=` field positions).

---

## 7. RAWG search strategy

RAWG uses a simpler query: `GET /games?genres=slug1,slug2&tags=slug3,slug4&ordering=-rating`. The response is sorted by rating descending. Metacritic score is preferred over RAWG's community rating when available, because it has a more calibrated prior.

RAWG has no tiered search. If a genre + tag combination returns too few results, the client can remove filters (the UI handles this via the filter sidebar).

---

## 8. Merge & ranking

Results from IGDB and RAWG are merged in the response and sorted by two criteria in order:

1. **Theme/keyword match count** (descending) — how many of the top-3 themes and top-3 keywords from the IGDB scorer appear in the game's actual tags. A game that IGDB itself tagged as `Horror` + `Stealth` for a user whose profile selected both scores higher than a game that only matched one.

2. **Bayesian popularity score** (descending) — tie-breaker that prevents obscure games from rising to the top purely on keyword luck.

RAWG results have `themeTags: []` (RAWG's taxonomy doesn't expose theme IDs), so they rank primarily on Bayesian score. IGDB results can rank higher if they carry matching themes/keywords.

---

## 9. Bayesian rating

Raw ratings penalize games with few reviews (a 10/10 from 3 users should not outrank a 9/10 from 10,000). The IMDb-style formula:

```
score = (rating × v + C × m) / (v + m)
```

Where:
- `rating` — normalized to 0–10 across all sources (IGDB is 0–100 ÷ 10; RAWG community is 0–5 × 2; Metacritic is 0–100 ÷ 10)
- `v` — actual vote/rating count
- `C = 6.5` — assumed mean quality (a game with no reviews is treated as slightly above average)
- `m = 50` — confidence prior (a game behaves as if it already has 50 votes at the mean)

For Metacritic, `m = 30` is used instead (critic samples are smaller but more authoritative than user counts).

---

## 10. Session & auth

Spotify OAuth tokens are stored server-side in the Express session. The frontend never receives them.

```
Browser → GET /api/v1/auth/login
       ← 302 to accounts.spotify.com/authorize

Spotify → GET /api/v1/auth/callback?code=...
        → session.accessToken, session.refreshToken, session.tokenExpiry

All subsequent API calls: spotify.ts reads from session, auto-refreshes
60 seconds before expiry, writes new token back to session.
```

`requireAuth` middleware returns `401` if no `accessToken` is present. The client redirects to `/login` on any `401`.

---

## 11. API reference

### Authentication
| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/auth/login` | Redirect to Spotify OAuth |
| GET | `/api/v1/auth/callback` | OAuth callback; stores tokens |
| GET | `/api/v1/auth/refresh` | Manual token refresh |
| GET | `/api/v1/auth/logout` | Destroy session |

### Core
| Method | Path | Key query params | Description |
|---|---|---|---|
| GET | `/api/v1/health` | — | Server + auth status |
| GET | `/api/v1/profile/taste` | `timeRange`, `limit` | Averaged TasteProfile + top tracks |
| GET | `/api/v1/recommend/games` | `timeRange`, `count`, `sources`, `platforms`, `releasedAfter`, `releasedBefore`, `spotifyType`, `spotifyId` | Game recommendations |

### Dev tools
| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/dev/analyze` | Full profile + all scorer rankings with sensitivities |
| GET | `/api/v1/dev/game?search=&source=` | Ground-truth game lookup (genres/themes/keywords) |
| GET | `/api/v1/dev/spotify-search?q=` | Find OST playlists/albums by game name |
| GET | `/api/v1/dev/keywords?search=` | Look up IGDB keyword IDs |
| GET | `/api/v1/dev/score?energy=&valence=...` | Pure scorer computation from a manual taste vector |

---

## 12. Key files

| File | Role |
|---|---|
| `shared/types.ts` | Single source of truth for all shared interfaces (`TasteProfile`, `GameResult`, `RecommendGamesResponse`, etc.) |
| `server/src/routes/recommend.ts` | Main recommendation endpoint; orchestrates Spotify fetch → profile build → parallel game search → sort |
| `server/src/services/tasteProfile.ts` | Averages audio features, computes std devs, normalizes tempo/loudness |
| `server/src/services/igdb.ts` | 54 scorers (genres + themes + keywords), tiered search, Bayesian rating, platform map |
| `server/src/services/featureMap.ts` | 19 RAWG scorers (genres + tags) |
| `server/src/services/rawg.ts` | RAWG API wrapper, platform map, game search |
| `server/src/services/spotify.ts` | Spotify API wrapper with auto token refresh; top tracks, playlist/album fetch |
| `server/src/services/reccobeats.ts` | Audio feature extraction (batch, handles chunking for >40 tracks) |
| `server/src/services/tokenManager.ts` | Generic token lifecycle (fetch, cache, refresh 60s before expiry) |
| `server/src/routes/auth.ts` | Spotify OAuth flow |
| `server/src/routes/dev.ts` | Developer tuning endpoints |
| `client/src/store/api.ts` | RTK Query API slice; all endpoint definitions and cache configuration |
| `client/src/routes/GameRecommendations.tsx` | Top-tracks recommendation UI |
| `client/src/routes/PlaylistRecommendations.tsx` | Playlist/album URL input + recommendations UI |
| `client/src/components/GameCard.tsx` | Game card (cover, rating, matched tags, source link) |
| `client/src/components/GameFilters.tsx` | Filter sidebar (time range, sources, platforms, date window, count) |

---

## 13. Phase roadmap

| Phase | Status | Description |
|---|---|---|
| 1 | ✅ Done | Spotify OAuth + taste profile (`/profile/taste`) |
| 2 | ✅ Done | Feature mapping + RAWG + IGDB query (`/recommend/games`) |
| 3 | ✅ Done | React frontend |
| 4 | Planned | Game → music: given a game title, recommend a playlist |
| 5 | Planned | PostgreSQL: persistent users, sessions, recommendation history; move RAWG cache to DB |
| 6 | Planned | Radar chart visualization, save recommended playlist to Spotify, deploy |
