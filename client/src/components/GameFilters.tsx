import { useState } from 'react'
import { ALL_SOURCES, type GameSource } from '@game-music-rec/shared'
import styles from './GameFilters.module.css'

export interface GameFilterState {
  timeRange: 'short_term' | 'medium_term' | 'long_term'
  count: number
  sources: GameSource[]
  platforms: string[]
  releasedAfter: string
  releasedBefore: string
}

export const DEFAULT_FILTERS: GameFilterState = {
  timeRange: 'medium_term',
  count: 20,
  sources: ['igdb'],
  platforms: [],
  releasedAfter: '',
  releasedBefore: '',
}

const PLATFORM_GROUPS = [
  {
    group: 'PC / Mac / Linux',
    platforms: [
      { slug: 'pc',          label: 'PC' },
      { slug: 'macos',       label: 'macOS' },
      { slug: 'linux',       label: 'Linux' },
      { slug: 'classic-mac', label: 'Classic Macintosh' },
      { slug: 'apple-ii',    label: 'Apple II' },
    ],
  },
  {
    group: 'Mobile',
    platforms: [
      { slug: 'ios',     label: 'iOS' },
      { slug: 'android', label: 'Android' },
    ],
  },
  {
    group: 'PlayStation',
    platforms: [
      { slug: 'ps5',     label: 'PS5' },
      { slug: 'ps4',     label: 'PS4' },
      { slug: 'ps3',     label: 'PS3' },
      { slug: 'ps2',     label: 'PS2' },
      { slug: 'ps1',     label: 'PS1' },
      { slug: 'ps-vita', label: 'PS Vita' },
      { slug: 'psp',     label: 'PSP' },
    ],
  },
  {
    group: 'Xbox',
    platforms: [
      { slug: 'xbox-series', label: 'Xbox Series X/S' },
      { slug: 'xbox-one',    label: 'Xbox One' },
      { slug: 'xbox-360',    label: 'Xbox 360' },
      { slug: 'xbox',        label: 'Xbox (original)' },
    ],
  },
  {
    group: 'Nintendo',
    platforms: [
      { slug: 'switch',   label: 'Switch' },
      { slug: 'wii-u',    label: 'Wii U' },
      { slug: 'wii',      label: 'Wii' },
      { slug: 'gamecube', label: 'GameCube' },
      { slug: 'n64',      label: 'Nintendo 64' },
      { slug: 'snes',     label: 'SNES' },
      { slug: 'nes',      label: 'NES' },
      { slug: '3ds',      label: '3DS' },
      { slug: 'ds',       label: 'DS' },
      { slug: 'dsi',      label: 'DSi' },
      { slug: 'gba',      label: 'Game Boy Advance' },
      { slug: 'gbc',      label: 'Game Boy Color' },
      { slug: 'gameboy',  label: 'Game Boy' },
    ],
  },
  {
    group: 'Atari',
    platforms: [
      { slug: 'atari-2600',      label: 'Atari 2600' },
      { slug: 'atari-5200',      label: 'Atari 5200' },
      { slug: 'atari-7800',      label: 'Atari 7800' },
      { slug: 'atari-8bit',      label: 'Atari 8-bit' },
      { slug: 'atari-st',        label: 'Atari ST' },
      { slug: 'atari-lynx',      label: 'Atari Lynx' },
      { slug: 'atari-flashback', label: 'Atari Flashback' },
      { slug: 'atari-xegs',      label: 'Atari XEGS' },
    ],
  },
  {
    group: 'Other retro',
    platforms: [
      { slug: 'commodore-amiga', label: 'Commodore / Amiga' },
    ],
  },
]

const TIME_RANGES = [
  { value: 'short_term',  label: 'Last 4 weeks' },
  { value: 'medium_term', label: 'Last 6 months' },
  { value: 'long_term',   label: 'All time' },
] as const

function Section({ label, count, summary, children }: {
  label: string
  count?: number
  summary?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(() => window.innerWidth >= 768)
  return (
    <details
      className={styles.section}
      open={open}
      onToggle={e => {
        e.stopPropagation();
        // Bug where closing platformgroup would close the platforms section entirely
        if (e.currentTarget.classList.contains("section"))
          setOpen((e.target as HTMLDetailsElement).open)
      }}
    >
      <summary className={styles.sectionSummary}>
        <span className={styles.sectionLabel}>{label}</span>
        {count !== undefined && <span className={styles.sectionCount}>({count})</span>}
        {summary && <span className={styles.sectionCount}>{summary}</span>}
        <span className={styles.sectionChevron} aria-hidden>›</span>
      </summary>
      <div className={styles.sectionBody}>{children}</div>
    </details>
  )
}

interface Props {
  filters: GameFilterState
  onChange: (filters: GameFilterState) => void
  dateError: string | null
  hideTimeRange?: boolean
}

export default function GameFilters({ filters, onChange, dateError, hideTimeRange }: Props) {
  function set<K extends keyof GameFilterState>(key: K, value: GameFilterState[K]) {
    onChange({ ...filters, [key]: value })
  }

  function toggleSource(source: GameSource) {
    if (filters.sources.includes(source) && filters.sources.length === 1) return
    const next = filters.sources.includes(source)
      ? filters.sources.filter(s => s !== source)
      : [...filters.sources, source]
    set('sources', next)
  }

  function togglePlatform(slug: string) {
    const next = filters.platforms.includes(slug)
      ? filters.platforms.filter(p => p !== slug)
      : [...filters.platforms, slug]
    set('platforms', next)
  }

  return (
    <div className={styles.filters}>

      {!hideTimeRange && (
        <Section label="Listening history">
          <label htmlFor="time-range" className="sr-only">Listening history time range</label>
          <select
            id="time-range"
            className={styles.select}
            value={filters.timeRange}
            onChange={e => set('timeRange', e.target.value as GameFilterState['timeRange'])}
          >
            {TIME_RANGES.map(r => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </Section>
      )}

      <Section label="Sources" count={filters.sources.length}>
        <div className={styles.checkList}>
          {ALL_SOURCES.map(source => {
            const isLast = filters.sources.includes(source) && filters.sources.length === 1
            return (
              <label
                key={source}
                className={`${styles.checkLabel} ${isLast ? styles.checkLabelDisabled : ''}`}
              >
                <input
                  type="checkbox"
                  checked={filters.sources.includes(source)}
                  disabled={isLast}
                  onChange={() => toggleSource(source)}
                />
                {source.toUpperCase()}
              </label>
            )
          })}
        </div>
      </Section>

      <Section label="Platforms" count={filters.platforms.length || undefined}>
        <div className={styles.platformGroups}>
          {PLATFORM_GROUPS.map(({ group, platforms }) => {
            const selectedCount = platforms.filter(p => filters.platforms.includes(p.slug)).length
            return (
              <details key={group} className={styles.platformGroup} onClick={e => e.stopPropagation()}>
                <summary className={styles.platformGroupSummary}>
                  <span className={styles.platformGroupHeading}>{group}</span>
                  {selectedCount > 0 && <span className={styles.platformGroupCount}>({selectedCount})</span>}
                  <span className={styles.platformGroupChevron} aria-hidden>›</span>
                </summary>
                <div className={styles.platformList}>
                  {platforms.map(p => (
                    <label key={p.slug} className={styles.checkLabel}>
                      <input
                        type="checkbox"
                        checked={filters.platforms.includes(p.slug)}
                        onChange={() => togglePlatform(p.slug)}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
              </details>
            )
          })}
        </div>
      </Section>

      <Section label="Release window" summary={
        filters.releasedAfter && filters.releasedBefore
          ? `${filters.releasedAfter.slice(0,4)}–${filters.releasedBefore.slice(0,4)}`
          : filters.releasedAfter
          ? `from ${filters.releasedAfter.slice(0,4)}`
          : filters.releasedBefore
          ? `to ${filters.releasedBefore.slice(0,4)}`
          : undefined
      }>
        <div className={styles.dateInputs}>
          <label className={styles.dateLabel}>
            From
            <input
              type="date"
              className={styles.dateInput}
              value={filters.releasedAfter}
              onChange={e => set('releasedAfter', e.target.value)}
              aria-describedby={dateError ? 'date-error' : undefined}
              aria-invalid={!!dateError}
            />
          </label>
          <label className={styles.dateLabel}>
            To
            <input
              type="date"
              className={styles.dateInput}
              value={filters.releasedBefore}
              onChange={e => set('releasedBefore', e.target.value)}
              aria-describedby={dateError ? 'date-error' : undefined}
              aria-invalid={!!dateError}
            />
          </label>
          {dateError && <span id="date-error" className={styles.dateError} role="alert">{dateError}</span>}
        </div>
      </Section>

      <Section label="Results" count={filters.count}>
        <div className={styles.rangeRow}>
          <input
            type="range"
            className={styles.rangeInput}
            min={1}
            max={40}
            value={filters.count}
            onChange={e => set('count', Number(e.target.value))}
            aria-label={`Number of results: ${filters.count}`}
          />
          <span className={styles.rangeValue} aria-hidden="true">{filters.count}</span>
        </div>
      </Section>

    </div>
  )
}
