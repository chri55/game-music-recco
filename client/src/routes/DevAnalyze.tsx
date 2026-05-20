import { useState, useEffect } from 'react'
import { useLazyGetDevAnalysisQuery, useLazyGetDevGameQuery, useLazyGetSpotifySearchQuery } from '../store/api'
import type { DevAnalysisResponse, GameInfo, ScorerEntry, SpotifySearchResult } from '@game-music-rec/shared'
import { parseSpotifyUrl } from '../utils/spotify'
import styles from './DevAnalyze.module.css'

const CACHE_KEY = 'dev-analyze-cache'

interface CachedAnalysis {
  data: DevAnalysisResponse
  label: string
  cachedAt: string
}

function readCache(): CachedAnalysis | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

function writeCache(data: DevAnalysisResponse, label: string) {
  const entry: CachedAnalysis = { data, label, cachedAt: new Date().toISOString() }
  localStorage.setItem(CACHE_KEY, JSON.stringify(entry))
  return entry
}

const TIME_RANGES = [
  { value: 'short_term',  label: 'Last 4 weeks' },
  { value: 'medium_term', label: 'Last 6 months' },
  { value: 'long_term',   label: 'All time' },
] as const

function FeatureBar({ label, value, raw, dim }: { label: string; value: number; raw?: string; dim?: boolean }) {
  return (
    <div className={styles.featureBar}>
      <div className={styles.featureBarHeader}>
        <span className={styles.featureBarLabel}>{label}</span>
        <span className={styles.featureBarValue}>{raw ?? (value || 0).toFixed(3)}</span>
      </div>
      <div className={styles.featureBarTrack}>
        <div
          className={dim ? styles.featureBarFillDim : styles.featureBarFill}
          style={{ width: `${value * 100}%` }}
        />
      </div>
    </div>
  )
}

function ScorerTable({ title, entries, selectedIds }: {
  title: string
  entries: ScorerEntry[]
  selectedIds: number[]
}) {
  const max = entries[0]?.score ?? 1
  return (
    <div>
      <h3 className={styles.scorerTableHeading}>{title}</h3>
      <table className={styles.scorerTable}>
        <tbody>
          {entries.map(e => {
            const selected = selectedIds.includes(e.id)
            return (
              <tr key={e.id} className={selected ? styles.scorerRowSelected : styles.scorerRow}>
                <td className={`${styles.scorerName} ${selected ? styles.scorerNameSelected : ''}`}>
                  {selected ? '▶ ' : ''}{e.name}
                </td>
                <td className={styles.scorerBarCell}>
                  <div className={styles.scorerBarTrack}>
                    <div
                      className={`${styles.scorerBarFill} ${selected ? styles.scorerBarFillSelected : ''}`}
                      style={{ width: `${(e.score / max) * 100}%` }}
                    />
                  </div>
                </td>
                <td className={styles.scorerScore}>{e.score.toFixed(3)}</td>
                <td className={styles.scorerId}>#{e.id}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function buildSuggestions(entry: ScorerEntry, currentScore: number, targetScore: number, profile: DevAnalysisResponse['profile']): string[] {
  const gap = targetScore - currentScore
  const sorted = Object.entries(entry.sensitivities)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 4)

  const lines: string[] = [`Score gap: ${currentScore.toFixed(3)} → needs ~${targetScore.toFixed(3)} (gap: +${gap.toFixed(3)})`]
  lines.push('Strongest levers:')

  for (const [feat, sens] of sorted) {
    const val = (profile as any)[feat] as number
    if (sens > 0.05 && val < 0.4) {
      lines.push(`  ↑ ${feat} (sensitivity +${sens.toFixed(2)}, current ${val.toFixed(2)}) — increasing weight here helps`)
    } else if (sens > 0.05 && val >= 0.4) {
      lines.push(`  ✓ ${feat} (sensitivity +${sens.toFixed(2)}, current ${val.toFixed(2)}) — already contributing`)
    } else if (sens < -0.05 && val > 0.6) {
      lines.push(`  ↓ ${feat} (sensitivity ${sens.toFixed(2)}, current ${val.toFixed(2)}) — high value is hurting this scorer`)
    } else if (Math.abs(sens) > 0.02) {
      lines.push(`  · ${feat} (sensitivity ${sens.toFixed(2)}, current ${val.toFixed(2)})`)
    }
  }

  return lines
}

interface CategoryTag {
  id?: number
  name: string
  slug?: string
  matchStatus: 'hit' | 'gap' | 'extra'
}

const TAG_CLASS: Record<'hit' | 'gap' | 'extra', string> = {
  hit: styles.tagHit,
  gap: styles.tagGap,
  extra: styles.tagExtra,
}

function GameComparison({ analysis, selectedGame, onChangeGame }: {
  analysis: DevAnalysisResponse
  selectedGame: GameInfo | null
  onChangeGame: () => void
}) {
  function annotate(
    items: Array<{ id?: number; name: string; slug?: string }>,
    selectedIds: number[]
  ): CategoryTag[] {
    return items.map(item => ({
      ...item,
      matchStatus: item.id != null && selectedIds.includes(item.id) ? 'hit' : 'gap',
    }))
  }

  function findScorerEntry(id: number | undefined, scorerList: ScorerEntry[]): ScorerEntry | null {
    if (id == null) return null
    return scorerList.find(e => e.id === id) ?? null
  }

  function selectionThreshold(scorerList: ScorerEntry[], selectedIds: number[]): number {
    const selected = scorerList.filter(e => selectedIds.includes(e.id))
    if (!selected.length) return 0
    return Math.min(...selected.map(e => e.score))
  }

  const genreAnnotated = selectedGame ? annotate(selectedGame.genres, analysis.selectedGenreIds) : []
  const themeAnnotated = selectedGame ? annotate(selectedGame.themes, analysis.selectedThemeIds) : []
  const keywordAnnotated = selectedGame ? annotate(selectedGame.keywords, analysis.selectedKeywordIds) : []

  const extraGenreIds = analysis.selectedGenreIds.filter(id => !selectedGame?.genres.some(g => g.id === id))
  const extraThemeIds = analysis.selectedThemeIds.filter(id => !selectedGame?.themes.some(t => t.id === id))
  const extraKeywordIds = analysis.selectedKeywordIds.filter(id => !selectedGame?.keywords.some(k => k.id === id))

  const genreThreshold = selectionThreshold(analysis.genreScores, analysis.selectedGenreIds)
  const themeThreshold = selectionThreshold(analysis.themeScores, analysis.selectedThemeIds)
  const keywordThreshold = selectionThreshold(analysis.keywordScores, analysis.selectedKeywordIds)

  return (
    <div className={styles.comparison}>
      <h2 className={styles.comparisonTitle}>Ground-truth comparison</h2>
      <p className={styles.comparisonHint}>
        {!selectedGame
          ? 'Search for a game above to compare its real genres/themes/keywords against what the mapper selected.'
          : 'Showing how the mapper\'s selections match the game\'s actual categories.'}
        <br />
        <span className={styles.legend}>
          <span className={`${styles.legendTag} ${styles.legendTagHit}`}>hit</span>
          <span className={`${styles.legendTag} ${styles.legendTagGap}`}>gap — in game, not selected</span>
          <span className={`${styles.legendTag} ${styles.legendTagNeutral}`}>extra — selected, not in game</span>
        </span>
      </p>

      {selectedGame && (
        <div>
          <div className={styles.gameHeader}>
            {selectedGame.cover && (
              <img src={selectedGame.cover} alt={selectedGame.name} className={styles.gameCover} />
            )}
            <div className={styles.gameInfo}>
              <div className={styles.gameNameRow}>
                <strong className={styles.gameName}>{selectedGame.name}</strong>
                <span className={styles.gameSourceBadge}>{selectedGame.source.toUpperCase()}</span>
                <button className={styles.changeButton} onClick={onChangeGame}>
                  ✕ change
                </button>
              </div>

              {[
                { label: 'Genres',   tags: genreAnnotated,   extraIds: extraGenreIds,   scorers: analysis.genreScores },
                { label: 'Themes',   tags: themeAnnotated,   extraIds: extraThemeIds,   scorers: analysis.themeScores },
                { label: 'Keywords', tags: keywordAnnotated, extraIds: extraKeywordIds, scorers: analysis.keywordScores },
              ].map(({ label, tags, extraIds, scorers }) => {
                const extraEntries = scorers.filter(e => extraIds.includes(e.id))
                return (
                  <div key={label} className={styles.categoryRow}>
                    <span className={styles.categoryLabel}>{label}:</span>
                    <span className={styles.tagList}>
                      {tags.map((t, i) => (
                        <span key={i} className={`${styles.tag} ${TAG_CLASS[t.matchStatus]}`}>
                          {t.name}{t.id != null ? ` #${t.id}` : ''}
                        </span>
                      ))}
                      {extraEntries.map(e => (
                        <span key={`extra-${e.id}`} className={`${styles.tag} ${styles.tagExtra}`}>
                          {e.name} #{e.id}
                        </span>
                      ))}
                      {tags.length === 0 && extraEntries.length === 0 && (
                        <span className={styles.tagNone}>none</span>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {selectedGame.source === 'igdb' && (() => {
            const allGaps: { label: string; entry: ScorerEntry; threshold: number }[] = []
            for (const g of genreAnnotated) {
              if (g.matchStatus === 'gap' && g.id != null) {
                const entry = findScorerEntry(g.id, analysis.genreScores)
                if (entry) allGaps.push({ label: `Genre: ${g.name}`, entry, threshold: genreThreshold })
              }
            }
            for (const t of themeAnnotated) {
              if (t.matchStatus === 'gap' && t.id != null) {
                const entry = findScorerEntry(t.id, analysis.themeScores)
                if (entry) allGaps.push({ label: `Theme: ${t.name}`, entry, threshold: themeThreshold })
              }
            }
            for (const k of keywordAnnotated) {
              if (k.matchStatus === 'gap' && k.id != null) {
                const entry = findScorerEntry(k.id, analysis.keywordScores)
                if (entry) allGaps.push({ label: `Keyword: ${k.name}`, entry, threshold: keywordThreshold })
              }
            }

            if (!allGaps.length) {
              return <div className={styles.allMatch}>All game categories are selected — mapper agrees with this game.</div>
            }

            return (
              <div>
                <h3 className={styles.suggestionsHeading}>Tuning suggestions</h3>
                <div className={styles.suggestionItems}>
                  {allGaps.map(({ label, entry, threshold }) => {
                    const lines = buildSuggestions(entry, entry.score, threshold, analysis.profile)
                    return (
                      <div key={entry.id} className={styles.suggestionBox}>
                        <div className={styles.suggestionTitle}>{label} #{entry.id}</div>
                        {lines.map((line, i) => (
                          <div key={i} className={i === 0 ? styles.suggestionGap : styles.suggestionLine}>{line}</div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {selectedGame.source === 'rawg' && (
            <p className={styles.rawgNote}>
              RAWG results are shown as reference only — scorer IDs aren't available for automated gap analysis.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function DevAnalyze() {
  const [searchQuery, setSearchQuery] = useState('')
  const [pasteMode, setPasteMode] = useState(false)
  const [historyMode, setHistoryMode] = useState(false)
  const [timeRange, setTimeRange] = useState<'short_term' | 'medium_term' | 'long_term'>('medium_term')
  const [pasteUrl, setPasteUrl] = useState('')
  const [selectedOst, setSelectedOst] = useState<SpotifySearchResult | null>(null)
  const [selectedGame, setSelectedGame] = useState<GameInfo | null>(null)
  const [cache, setCache] = useState<CachedAnalysis | null>(() => readCache())

  const [analyze, { data: freshData, isLoading: analyzing, isError: analyzeError, error }] = useLazyGetDevAnalysisQuery()
  const [searchSpotify, { data: ostResults, isLoading: spotifyLoading }] = useLazyGetSpotifySearchQuery()
  const [searchGame, { data: gameResults, isLoading: gameLoading }] = useLazyGetDevGameQuery()

  const data = freshData ?? cache?.data ?? null

  useEffect(() => {
    if (!freshData) return
    const label = selectedOst?.name ?? pasteUrl ?? TIME_RANGES.find(r => r.value === timeRange)?.label ?? timeRange
    setCache(writeCache(freshData, label))
  }, [freshData])

  function handleSearch() {
    const q = searchQuery.trim()
    if (!q) return
    setSelectedOst(null)
    setSelectedGame(null)
    searchSpotify(q)
    searchGame({ search: q, source: 'igdb' })
  }

  function handleSelectOst(ost: SpotifySearchResult) {
    setSelectedOst(ost)
    analyze({ spotifyType: ost.type, spotifyId: ost.id })
  }

  function handlePasteAnalyze() {
    if (!pasteUrl) return
    const parsed = parseSpotifyUrl(pasteUrl)
    if (!parsed) return
    setSelectedOst(null)
    analyze({ spotifyType: parsed.type, spotifyId: parsed.id })
  }

  function handleHistoryAnalyze() {
    setSelectedOst(null)
    analyze({ timeRange })
  }

  function clearCache() {
    localStorage.removeItem(CACHE_KEY)
    setCache(null)
  }

  const serverError = analyzeError && ((error as any)?.data?.error ?? 'Something went wrong')
  const isCached = !freshData && !!cache

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>Dev: Taste Profile Analyzer</h1>
      <p className={styles.hint}>
        Search for a game to find its OST on Spotify and compare scorer predictions.
        Use <code>/api/v1/dev/keywords?search=&lt;term&gt;</code> to look up IGDB keyword IDs.
      </p>

      {/* Unified game name search */}
      <div className={styles.searchRow}>
        <div className={styles.controlGroup}>
          <label className={styles.searchLabel}>Game name</label>
          <input
            type="text"
            className={styles.searchInput}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="e.g. Persona 3 Reload"
          />
        </div>
        <button
          className={styles.searchButton}
          onClick={handleSearch}
          disabled={spotifyLoading || gameLoading || !searchQuery.trim()}
        >
          {spotifyLoading || gameLoading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {/* Alternate modes */}
      <div className={styles.altModes}>
        <button className={styles.altModeLink} onClick={() => { setPasteMode(m => !m); setHistoryMode(false) }}>
          {pasteMode ? '▲ hide URL input' : '▼ or paste a Spotify URL directly'}
        </button>
        <button className={styles.altModeLink} onClick={() => { setHistoryMode(m => !m); setPasteMode(false) }}>
          {historyMode ? '▲ hide history mode' : '▼ or use my Spotify history'}
        </button>
      </div>

      {pasteMode && (
        <div className={styles.controls}>
          <div className={styles.controlGroup}>
            <label className={styles.controlLabel}>Spotify URL</label>
            <input
              type="url"
              className={styles.urlInput}
              value={pasteUrl}
              onChange={e => setPasteUrl(e.target.value)}
              placeholder="https://open.spotify.com/playlist/…"
            />
          </div>
          <button className={styles.analyzeButton} onClick={handlePasteAnalyze} disabled={analyzing || !pasteUrl}>
            {analyzing ? 'Analyzing…' : 'Analyze'}
          </button>
        </div>
      )}

      {historyMode && (
        <div className={styles.controls}>
          <div>
            <label className={styles.controlLabel}>Time range</label>
            <select value={timeRange} onChange={e => setTimeRange(e.target.value as typeof timeRange)}>
              {TIME_RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <button className={styles.analyzeButton} onClick={handleHistoryAnalyze} disabled={analyzing}>
            {analyzing ? 'Analyzing…' : 'Analyze'}
          </button>
        </div>
      )}

      {/* Side-by-side search results */}
      {(ostResults || gameResults) && !selectedOst && (
        <div className={styles.searchColumns}>
          <div>
            <div className={styles.resultsLabel}>OST / soundtrack (Spotify)</div>
            {spotifyLoading && <div className={styles.tagNone}>Searching Spotify…</div>}
            {ostResults && ostResults.length === 0 && <div className={styles.tagNone}>No results.</div>}
            {ostResults && (
              <div className={styles.resultsList}>
                {ostResults.map(ost => (
                  <button
                    key={ost.id}
                    className={styles.resultItem}
                    onClick={() => handleSelectOst(ost)}
                    disabled={analyzing}
                  >
                    {ost.image && <img src={ost.image} alt={ost.name} className={styles.resultCover} />}
                    <div>
                      <div className={styles.resultName}>{ost.name}</div>
                      <div className={styles.resultMeta}>
                        <span className={styles.gameSourceBadge}>{ost.type}</span>
                        {' '}{ost.owner}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className={styles.resultsLabel}>Game (IGDB)</div>
            {gameLoading && <div className={styles.tagNone}>Searching IGDB…</div>}
            {gameResults && gameResults.length === 0 && <div className={styles.tagNone}>No results.</div>}
            {gameResults && (
              <div className={styles.resultsList}>
                {gameResults.map(g => (
                  <button key={g.id} className={styles.resultItem} onClick={() => setSelectedGame(g)}>
                    {g.cover && <img src={g.cover} alt={g.name} className={styles.resultCover} />}
                    <div>
                      <div className={styles.resultName}>{g.name}</div>
                      <div className={styles.resultMeta}>{g.genres.map(x => x.name).join(', ') || '—'}</div>
                    </div>
                    {selectedGame?.id === g.id && <span className={styles.selectedMark}>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedOst && (
        <div className={styles.cacheBar}>
          <span className={styles.cacheBadge}>analyzing</span>
          <span className={styles.cacheLabel}>{selectedOst.name}</span>
          <span className={styles.cacheTime}>{selectedOst.type} · {selectedOst.owner}</span>
          <button className={styles.cacheClear} onClick={() => { setSelectedOst(null) }} aria-label="Clear selected playlist">✕</button>
        </div>
      )}

      {serverError && <p className={styles.errorText}>{String(serverError)}</p>}

      {isCached && cache && !selectedOst && (
        <div className={styles.cacheBar}>
          <span className={styles.cacheBadge}>cached</span>
          <span className={styles.cacheLabel}>{cache.label}</span>
          <span className={styles.cacheTime}>{new Date(cache.cachedAt).toLocaleString()}</span>
          <button className={styles.cacheClear} onClick={clearCache}>Clear</button>
        </div>
      )}

      {data && (
        <>
          <div className={styles.results}>
            <div>
              <h3 className={styles.profileHeading}>Profile ({data.profile.trackCount} tracks)</h3>
              <FeatureBar label="energy"           value={data.profile.energy} />
              <FeatureBar label="valence"          value={data.profile.valence} />
              <FeatureBar label="danceability"     value={data.profile.danceability} />
              <FeatureBar label="acousticness"     value={data.profile.acousticness} />
              <FeatureBar label="instrumentalness" value={data.profile.instrumentalness} />
              <FeatureBar label="tempo"            value={data.profile.tempo} raw={`${Math.round(data.profile.tempoRaw)} BPM`} />
              <FeatureBar label="loudness"         value={data.profile.loudness} raw={`${data.profile.loudnessRaw.toFixed(1)} dB`} />
              <FeatureBar label="liveness"         value={data.profile.liveness} />
              <FeatureBar label="speechiness"      value={data.profile.speechiness} />
              <FeatureBar label="mode"             value={data.profile.mode} raw={`${Math.round(data.profile.mode * 100)}% major`} />

              <div className={styles.varianceSection}>
                <div className={styles.varianceHeading}>Variance</div>
                <FeatureBar label="energy σ"          value={data.profile.energyStd} dim />
                <FeatureBar label="valence σ"         value={data.profile.valenceStd} dim />
                <FeatureBar label="tempo σ"           value={data.profile.tempoStd} dim />
                <FeatureBar label="danceability σ"    value={data.profile.danceabilityStd} dim />
                <FeatureBar label="instrumentalness σ" value={data.profile.instrumentalnessStd} dim />
              </div>

              <div className={styles.profileDescription}>
                {Object.entries(data.description).map(([k, v]) => (
                  <div key={k}><strong>{k}:</strong> {v}</div>
                ))}
              </div>
            </div>

            <div className={styles.scorerColumns}>
              <ScorerTable title="Genres"   entries={data.genreScores}   selectedIds={data.selectedGenreIds} />
              <ScorerTable title="Themes"   entries={data.themeScores}   selectedIds={data.selectedThemeIds} />
              <ScorerTable title="Keywords" entries={data.keywordScores} selectedIds={data.selectedKeywordIds} />
            </div>
          </div>

          <GameComparison
            analysis={data}
            selectedGame={selectedGame}
            onChangeGame={() => setSelectedGame(null)}
          />
        </>
      )}
    </div>
  )
}
