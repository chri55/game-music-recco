import { useState, useRef } from 'react'
import type { GameInfo, RankedGame, MusicSeedsResponse, GenreSearchResponse } from '@game-music-rec/shared'
import {
  useLazySearchGameQuery,
  useLazyGetMusicSeedsQuery,
  useLazyGetGenreSearchQuery,
} from '../store/api'
import styles from './DevMusicDebug.module.css'

function gameInfoToRanked(game: GameInfo, rank: number): RankedGame {
  return {
    igdbId: game.id,
    name: game.name,
    rank,
    themes: (game.themes ?? []).slice(0, 10).map(t => t.name),
    genres: (game.genres ?? []).slice(0, 10).map(g => g.name),
    keywords: (game.keywords ?? []).slice(0, 10).map(k => k.name),
  }
}

const AUDIO_KEYS: Array<{ key: keyof MusicSeedsResponse['audioTarget']; label: string }> = [
  { key: 'energy', label: 'Energy' },
  { key: 'valence', label: 'Valence' },
  { key: 'danceability', label: 'Danceability' },
  { key: 'acousticness', label: 'Acousticness' },
  { key: 'instrumentalness', label: 'Instrumentalness' },
  { key: 'tempo', label: 'Tempo (norm)' },
]

export default function DevMusicDebug() {
  // ── Section 1: game builder ─────────────────────────────────────
  const [gameQuery, setGameQuery] = useState('')
  const [games, setGames] = useState<RankedGame[]>([])
  const [covers, setCovers] = useState<Record<number, string | null>>({})
  const [seeds, setSeeds] = useState<MusicSeedsResponse | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dragIdx = useRef<number | null>(null)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [searchGame, { data: searchResults }] = useLazySearchGameQuery()
  const [getSeeds, { isFetching: seedsLoading, error: seedsError }] = useLazyGetMusicSeedsQuery()

  function handleGameQueryChange(val: string) {
    setGameQuery(val)
    setDropdownOpen(true)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    if (val.trim().length >= 2)
      searchTimeout.current = setTimeout(() => searchGame(val.trim()), 500)
  }

  function addGame(game: GameInfo) {
    if (games.some(g => g.igdbId === game.id)) return
    const rank = games.length + 1
    setGames(prev => [...prev, gameInfoToRanked(game, rank)])
    setCovers(prev => ({ ...prev, [game.id]: game.cover ?? null }))
    setGameQuery('')
    setDropdownOpen(false)
  }

  function removeGame(igdbId: number) {
    setGames(prev => {
      const next = prev.filter(g => g.igdbId !== igdbId).map((g, i) => ({ ...g, rank: i + 1 }))
      return next
    })
  }

  function onDragStart(idx: number) { dragIdx.current = idx }
  function onDragOver(e: React.DragEvent, idx: number) {
    e.preventDefault()
    if (dragIdx.current === null || dragIdx.current === idx) return
    setGames(prev => {
      const next = [...prev]
      const [moved] = next.splice(dragIdx.current!, 1)
      next.splice(idx, 0, moved)
      dragIdx.current = idx
      return next.map((g, i) => ({ ...g, rank: i + 1 }))
    })
  }

  async function handleGetSeeds() {
    if (!games.length) return
    const result = await getSeeds(games)
    if ('data' in result && result.data) setSeeds(result.data)
  }

  const maxSeedWeight = seeds?.genreSeeds.length ?? 1

  // ── Section 2: genre search tester ──────────────────────────────
  const [genreInput, setGenreInput] = useState('')
  const [genreType, setGenreType] = useState<'artist' | 'album'>('artist')
  const [genreResults, setGenreResults] = useState<GenreSearchResponse | null>(null)

  const [searchGenre, { isFetching: genreLoading, error: genreError }] = useLazyGetGenreSearchQuery()

  async function handleGenreSearch() {
    if (!genreInput.trim()) return
    const result = await searchGenre({ genre: genreInput.trim(), type: genreType })
    if ('data' in result && result.data) setGenreResults(result.data)
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>Music Debug</h1>
      <p className={styles.hint}>
        Build a game ranking → get genre seeds &amp; audio target. Test genre strings against Spotify directly.
      </p>

      {/* ── Section 1: Music Seeds ───────────────────────────── */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Music Seeds</h2>

        <div className={styles.builderRow}>
          {/* Left: game search + ranked list */}
          <div className={styles.builderLeft}>
            <div className={styles.searchWrap}>
              <input
                className={styles.searchInput}
                placeholder="Search game…"
                value={gameQuery}
                onChange={e => handleGameQueryChange(e.target.value)}
                onFocus={() => setDropdownOpen(true)}
                onBlur={() => setTimeout(() => setDropdownOpen(false), 150)}
              />
              {dropdownOpen && searchResults && searchResults.length > 0 && (
                <div className={styles.dropdown} role="listbox" aria-label="Game search results">
                  {searchResults.slice(0, 8).map(g => (
                    <div
                      key={g.id}
                      role="option"
                      aria-selected={false}
                      tabIndex={0}
                      className={styles.dropdownItem}
                      onMouseDown={() => addGame(g)}
                      onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && addGame(g)}
                    >
                      {g.cover
                        ? <img src={g.cover} alt={g.name} className={styles.dropdownThumb} />
                        : <span className={styles.dropdownThumb} />}
                      <span>{g.name}</span>
                      {(g.versionTitle || (g.platforms && g.platforms.length > 0)) && (
                        <span className={styles.dropdownMeta}>
                          {[g.versionTitle, g.platforms?.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <ol className={styles.rankList}>
              {games.map((g, i) => (
                <li
                  key={g.igdbId}
                  className={styles.rankItem}
                  draggable
                  onDragStart={() => onDragStart(i)}
                  onDragOver={e => onDragOver(e, i)}
                >
                  {covers[g.igdbId] && (
                    <img src={covers[g.igdbId]!} alt={g.name} className={styles.dropdownThumb} />
                  )}
                  <span className={styles.rankNum}>{g.rank}.</span>
                  <span className={styles.rankName}>{g.name}</span>
                  <button className={styles.rankRemove} onClick={() => removeGame(g.igdbId)} aria-label={`Remove ${g.name}`}>×</button>
                </li>
              ))}
            </ol>

            <button
              className={styles.getButton}
              disabled={!games.length || seedsLoading}
              onClick={handleGetSeeds}
            >
              {seedsLoading ? 'Loading…' : 'Get Seeds'}
            </button>

            {seedsError && (
              <p className={styles.errorText}>
                {'data' in (seedsError as any) ? (seedsError as any).data?.error : 'Request failed'}
              </p>
            )}
          </div>

          {/* Right: seeds result */}
          {seeds && (
            <div className={`${styles.builderRight} ${styles.seedsPanel}`}>
              <p className={styles.seedsLabel}>Genre Seeds ({seeds.genreSeeds.length})</p>
              <div className={styles.seedList}>
                {seeds.genreSeeds.map((g, i) => (
                  <div key={g} className={styles.seedRow}>
                    <span className={styles.seedRank}>{i + 1}</span>
                    <span className={styles.seedGenre}>{g}</span>
                    <div className={styles.seedBar}>
                      <div
                        className={styles.seedBarFill}
                        style={{ width: `${((maxSeedWeight - i) / maxSeedWeight) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className={styles.seedsLabel}>Audio Target</p>
              <div className={styles.audioGrid}>
                {AUDIO_KEYS.map(({ key, label }) => {
                  const val = seeds.audioTarget[key]
                  if (val === undefined) return null
                  return (
                    <div key={key} className={styles.audioRow}>
                      <span className={styles.audioKey}>{label}</span>
                      <span className={styles.audioVal}>{val.toFixed(2)}</span>
                      <div className={styles.audioBar}>
                        <div className={styles.audioBarFill} style={{ width: `${val * 100}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Section 2: Genre Search Tester ──────────────────────── */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Genre Search Tester</h2>

        <div className={styles.genreRow}>
          <div className={styles.genreInputGroup}>
            <label className={styles.label}>Genre string</label>
            <input
              className={styles.genreInput}
              placeholder='e.g. "doom metal"'
              value={genreInput}
              onChange={e => setGenreInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleGenreSearch()}
            />
          </div>

          <div className={styles.typeGroup}>
            {(['artist', 'album'] as const).map(t => (
              <label key={t} className={styles.typeLabel}>
                <input
                  type="radio"
                  name="genreType"
                  value={t}
                  checked={genreType === t}
                  onChange={() => setGenreType(t)}
                />
                {t}
              </label>
            ))}
          </div>

          <button
            className={styles.searchBtn}
            disabled={!genreInput.trim() || genreLoading}
            onClick={handleGenreSearch}
          >
            {genreLoading ? 'Searching…' : 'Search'}
          </button>
        </div>

        {genreError && (
          <p className={styles.errorText}>
            {'data' in (genreError as any) ? (genreError as any).data?.error : 'Request failed'}
          </p>
        )}

        {genreResults && (
          <>
            <p className={styles.resultsMeta}>
              <strong>{genreResults.count}</strong> result{genreResults.count !== 1 ? 's' : ''} for{' '}
              &ldquo;{genreResults.genre}&rdquo; ({genreResults.type})
            </p>

            {genreResults.count === 0 ? (
              <p className={styles.noResults}>No results — this genre string may not match Spotify artist tags.</p>
            ) : (
              <table className={styles.resultsTable}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Name</th>
                    {genreResults.type === 'album' && <th>Artist</th>}
                    {genreResults.type === 'artist' && <th>Genres</th>}
                  </tr>
                </thead>
                <tbody>
                  {genreResults.items.map((item, i) => (
                    <tr key={item.id}>
                      <td className={styles.muted}>{i + 1}</td>
                      <td>{item.name}</td>
                      {genreResults.type === 'album' && <td className={styles.muted}>{item.artist ?? '—'}</td>}
                      {genreResults.type === 'artist' && (
                        <td>
                          <div className={styles.genreTagList}>
                            {(item.genres ?? []).map(g => (
                              <span key={g} className={styles.genreTag}>{g}</span>
                            ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </section>
    </div>
  )
}
