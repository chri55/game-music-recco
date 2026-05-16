import { useState } from 'react'
import { useLazyGetDevAnalysisQuery, useLazyGetDevGameQuery } from '../store/api'
import type { DevAnalysisResponse, GameInfo, ScorerEntry } from '@game-music-rec/shared'
import styles from './DevAnalyze.module.css'

const TIME_RANGES = [
  { value: 'short_term',  label: 'Last 4 weeks' },
  { value: 'medium_term', label: 'Last 6 months' },
  { value: 'long_term',   label: 'All time' },
] as const

function FeatureBar({ label, value, raw }: { label: string; value: number; raw?: string }) {
  return (
    <div className={styles.featureBar}>
      <div className={styles.featureBarHeader}>
        <span className={styles.featureBarLabel}>{label}</span>
        <span className={styles.featureBarValue}>{raw ?? value.toFixed(3)}</span>
      </div>
      <div className={styles.featureBarTrack}>
        <div className={styles.featureBarFill} style={{ width: `${value * 100}%` }} />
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

function GameComparison({ analysis }: { analysis: DevAnalysisResponse }) {
  const [gameSearch, setGameSearch] = useState('')
  const [gameSource, setGameSource] = useState<'igdb' | 'rawg'>('igdb')
  const [selectedGame, setSelectedGame] = useState<GameInfo | null>(null)
  const [fetchGame, { data: gameResults, isLoading: gameLoading, isError: gameError }] = useLazyGetDevGameQuery()

  function handleSearch() {
    if (!gameSearch.trim()) return
    setSelectedGame(null)
    fetchGame({ search: gameSearch.trim(), source: gameSource })
  }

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
        Search for a game to see its real genres/themes/keywords vs what the mapper selected for this soundtrack.
        <br />
        <span className={styles.legend}>
          <span className={`${styles.legendTag} ${styles.legendTagHit}`}>hit</span>
          <span className={`${styles.legendTag} ${styles.legendTagGap}`}>gap — in game, not selected</span>
          <span className={`${styles.legendTag} ${styles.legendTagNeutral}`}>extra — selected, not in game</span>
        </span>
      </p>

      <div className={styles.searchRow}>
        <div>
          <label className={styles.searchLabel}>Source</label>
          <div className={styles.radioGroup}>
            {(['igdb', 'rawg'] as const).map(src => (
              <label key={src} className={styles.radioLabel}>
                <input type="radio" checked={gameSource === src} onChange={() => setGameSource(src)} />
                {src.toUpperCase()}
              </label>
            ))}
          </div>
        </div>
        <div className={styles.controlGroup}>
          <label className={styles.searchLabel}>Game name</label>
          <input
            type="text"
            className={styles.searchInput}
            value={gameSearch}
            onChange={e => setGameSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="e.g. Elden Ring"
          />
        </div>
        <button className={styles.searchButton} onClick={handleSearch} disabled={gameLoading || !gameSearch.trim()}>
          {gameLoading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {gameError && <p className={styles.errorText}>Error searching for game.</p>}

      {gameResults && !selectedGame && (
        <div className={styles.resultsList}>
          <div className={styles.resultsLabel}>Click a result to compare:</div>
          {gameResults.length === 0 && <span className={styles.tagNone}>No results found.</span>}
          {gameResults.map(g => (
            <button key={g.id} className={styles.resultItem} onClick={() => setSelectedGame(g)}>
              {g.cover && <img src={g.cover} alt="" className={styles.resultCover} />}
              <div>
                <div className={styles.resultName}>{g.name}</div>
                <div className={styles.resultMeta}>{g.source.toUpperCase()} · {g.genres.map(x => x.name).join(', ') || '—'}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedGame && (
        <div>
          <div className={styles.gameHeader}>
            {selectedGame.cover && (
              <img src={selectedGame.cover} alt="" className={styles.gameCover} />
            )}
            <div className={styles.gameInfo}>
              <div className={styles.gameNameRow}>
                <strong className={styles.gameName}>{selectedGame.name}</strong>
                <span className={styles.gameSourceBadge}>{selectedGame.source.toUpperCase()}</span>
                <button className={styles.changeButton} onClick={() => setSelectedGame(null)}>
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
  const [mode, setMode] = useState<'history' | 'url'>('history')
  const [timeRange, setTimeRange] = useState<'short_term' | 'medium_term' | 'long_term'>('medium_term')
  const [url, setUrl] = useState('')
  const [analyze, { data, isLoading, isError, error }] = useLazyGetDevAnalysisQuery()

  function handleAnalyze() {
    if (mode === 'url' && url) {
      analyze({ playlistUrl: url })
    } else {
      analyze({ timeRange })
    }
  }

  const serverError = isError && ((error as any)?.data?.error ?? 'Something went wrong')

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>Dev: Taste Profile Analyzer</h1>
      <p className={styles.hint}>
        Analyze any game soundtrack or your own Spotify history to see how scorer weights fire.
        Use <code>/api/v1/dev/keywords?search=&lt;term&gt;</code> to look up IGDB keyword IDs.
      </p>

      <div className={styles.controls}>
        <div>
          <label className={styles.controlLabel}>Source</label>
          <div className={styles.radioGroup}>
            <label className={styles.radioLabel}>
              <input type="radio" checked={mode === 'history'} onChange={() => setMode('history')} />
              My history
            </label>
            <label className={styles.radioLabel}>
              <input type="radio" checked={mode === 'url'} onChange={() => setMode('url')} />
              Playlist / Album URL
            </label>
          </div>
        </div>

        {mode === 'history' ? (
          <div>
            <label className={styles.controlLabel}>Time range</label>
            <select value={timeRange} onChange={e => setTimeRange(e.target.value as typeof timeRange)}>
              {TIME_RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
        ) : (
          <div className={styles.controlGroup}>
            <label className={styles.controlLabel}>Spotify URL</label>
            <input
              type="url"
              className={styles.urlInput}
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://open.spotify.com/playlist/…"
            />
          </div>
        )}

        <button className={styles.analyzeButton} onClick={handleAnalyze} disabled={isLoading || (mode === 'url' && !url)}>
          {isLoading ? 'Analyzing…' : 'Analyze'}
        </button>
      </div>

      {serverError && <p className={styles.errorText}>{String(serverError)}</p>}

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

          <GameComparison analysis={data} />
        </>
      )}
    </div>
  )
}
