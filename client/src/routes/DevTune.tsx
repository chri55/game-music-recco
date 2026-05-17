import { useState, useEffect } from 'react'
import { useGetDevScoreQuery } from '../store/api'
import type { ScorerEntry } from '@game-music-rec/shared'
import styles from './DevTune.module.css'

interface SliderProfile {
  energy: number
  valence: number
  danceability: number
  acousticness: number
  instrumentalness: number
  tempo: number
  liveness: number
  speechiness: number
  mode: number
  energyStd: number
  valenceStd: number
  tempoStd: number
  danceabilityStd: number
  instrumentalnessStd: number
}

const DEFAULTS: SliderProfile = {
  energy: 0.5,
  valence: 0.5,
  danceability: 0.5,
  acousticness: 0.3,
  instrumentalness: 0.5,
  tempo: 0.5,
  liveness: 0.15,
  speechiness: 0.05,
  mode: 0.6,
  energyStd: 0.15,
  valenceStd: 0.15,
  tempoStd: 0.1,
  danceabilityStd: 0.15,
  instrumentalnessStd: 0.15,
}

const MAIN_FEATURES: Array<{ key: keyof SliderProfile; label: string; format?: (v: number) => string }> = [
  { key: 'energy',           label: 'Energy' },
  { key: 'valence',          label: 'Valence' },
  { key: 'danceability',     label: 'Danceability' },
  { key: 'acousticness',     label: 'Acousticness' },
  { key: 'instrumentalness', label: 'Instrumentalness' },
  { key: 'tempo',            label: 'Tempo', format: v => `${Math.round(v * 140 + 60)} BPM` },
  { key: 'liveness',         label: 'Liveness' },
  { key: 'speechiness',      label: 'Speechiness' },
  { key: 'mode',             label: 'Mode', format: v => `${Math.round(v * 100)}% major` },
]

const STD_FEATURES: Array<{ key: keyof SliderProfile; label: string }> = [
  { key: 'energyStd',           label: 'Energy σ' },
  { key: 'valenceStd',          label: 'Valence σ' },
  { key: 'tempoStd',            label: 'Tempo σ' },
  { key: 'danceabilityStd',     label: 'Danceability σ' },
  { key: 'instrumentalnessStd', label: 'Instrumentalness σ' },
]

function Slider({ label, value, format, onChange }: {
  label: string
  value: number
  format?: (v: number) => string
  onChange: (v: number) => void
}) {
  return (
    <div className={styles.sliderRow}>
      <div className={styles.sliderMeta}>
        <span className={styles.sliderLabel}>{label}</span>
        <span className={styles.sliderValue}>{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        className={styles.sliderInput}
        onChange={e => onChange(parseFloat(e.target.value))}
      />
    </div>
  )
}

function ScorerTable({ title, entries, selectedIds }: {
  title: string
  entries: ScorerEntry[]
  selectedIds: number[]
}) {
  const max = Math.max(entries[0]?.score ?? 1, 0.001)
  return (
    <div>
      <h3 className={styles.tableHeading}>{title}</h3>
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
                      style={{ width: `${Math.max(0, (e.score / max)) * 100}%` }}
                    />
                  </div>
                </td>
                <td className={styles.scorerScore}>{e.score.toFixed(3)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function DevTune() {
  const [profile, setProfile] = useState<SliderProfile>(DEFAULTS)
  const [debouncedProfile, setDebouncedProfile] = useState<SliderProfile>(DEFAULTS)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedProfile(profile), 150)
    return () => clearTimeout(t)
  }, [profile])

  const { data } = useGetDevScoreQuery(debouncedProfile)

  function set(key: keyof SliderProfile, value: number) {
    setProfile(p => ({ ...p, [key]: value }))
  }

  function reset() {
    setProfile(DEFAULTS)
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.pageTitle}>Dev: Scorer Tuner</h1>
        <button className={styles.resetButton} onClick={reset}>Reset defaults</button>
      </div>
      <p className={styles.hint}>
        Drag sliders to see how scorer rankings change in real time.
        Navigate to <a href="/dev/analyze">/dev/analyze</a> to compare against a real OST.
      </p>

      <div className={styles.layout}>
        {/* Left panel: sliders */}
        <div className={styles.sliders}>
          <div className={styles.sliderSection}>
            <div className={styles.sliderSectionHeading}>Features</div>
            {MAIN_FEATURES.map(({ key, label, format }) => (
              <Slider key={key} label={label} value={profile[key]} format={format} onChange={v => set(key, v)} />
            ))}
          </div>
          <div className={styles.sliderSection}>
            <div className={styles.sliderSectionHeading}>Variance</div>
            {STD_FEATURES.map(({ key, label }) => (
              <Slider key={key} label={label} value={profile[key]} onChange={v => set(key, v)} />
            ))}
          </div>
        </div>

        {/* Right panel: scorer tables */}
        <div className={styles.scorers}>
          {data ? (
            <>
              <ScorerTable title="Genres"   entries={data.genreScores}   selectedIds={data.selectedGenreIds} />
              <ScorerTable title="Themes"   entries={data.themeScores}   selectedIds={data.selectedThemeIds} />
              <ScorerTable title="Keywords" entries={data.keywordScores} selectedIds={data.selectedKeywordIds} />
            </>
          ) : (
            <div className={styles.loading}>Loading…</div>
          )}
        </div>
      </div>
    </div>
  )
}
