import { useState, type CSSProperties } from 'react'
import { getTeamByName } from '../lib/teams'
import { formatWeekday } from '../lib/format'
import { GlassCard } from './GlassCard'

function hashString(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function seededRange(key: string, min: number, max: number): number {
  const unit = (hashString(key) % 1000) / 1000
  return min + unit * (max - min)
}

function seededSign(key: string): number {
  return hashString(key) % 2 === 0 ? 1 : -1
}

function emblemMotion(matchId: string, side: 'home' | 'away'): CSSProperties {
  const duration = seededRange(`${matchId}:${side}:dur`, 16, 26)
  const delay = seededRange(`${matchId}:${side}:delay`, 2, 20)
  const dx = seededRange(`${matchId}:${side}:dx`, 6, 14) * seededSign(`${matchId}:${side}:dx-sign`)
  const dy = seededRange(`${matchId}:${side}:dy`, 4, 12) * seededSign(`${matchId}:${side}:dy-sign`)
  const dr = seededRange(`${matchId}:${side}:rot`, 4, 10) * seededSign(`${matchId}:${side}:rot-sign`)

  return {
    '--wm-dur': `${duration.toFixed(2)}s`,
    '--wm-delay': `-${delay.toFixed(2)}s`,
    '--wm-dx': `${dx.toFixed(1)}px`,
    '--wm-dy': `${dy.toFixed(1)}px`,
    '--wm-dr': `${dr.toFixed(1)}deg`,
  } as CSSProperties
}

function cardMotion(matchId: string): CSSProperties {
  return {
    '--sheen-delay': `${seededRange(`${matchId}:sheen`, 0, 6).toFixed(2)}s`,
  } as CSSProperties
}

interface Starlet {
  letter: string
  username: string
  userId: string
}

interface MatchCardProps {
  matchId: string
  homeTeam: string
  awayTeam: string
  date: string
  time: string
  homeScore?: number | null
  awayScore?: number | null
  status: 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'HALFTIME'
  onClick?: () => void
  isNext?: boolean
  id?: string
  isFavorite?: boolean
  favoriteCount?: number
  starlets?: Starlet[]
  glowLevel?: 0 | 1 | 2 | 3
  hasPredicted?: boolean
  onFavoriteToggle?: () => void
  onFavoriteClick?: () => void
}

export function MatchCard({
  matchId,
  homeTeam,
  awayTeam,
  date,
  time,
  homeScore,
  awayScore,
  status,
  onClick,
  isNext = false,
  id,
  isFavorite = false,
  favoriteCount = 0,
  starlets = [],
  glowLevel = 0,
  hasPredicted = false,
  onFavoriteToggle,
  onFavoriteClick,
}: MatchCardProps) {
  const home = getTeamByName(homeTeam)
  const away = getTeamByName(awayTeam)

  const glowClass = glowLevel > 0 ? ` match-card--glow-${glowLevel}` : ''
  const [starAnimating, setStarAnimating] = useState(false)

  const handleStarToggle = (e: React.MouseEvent) => {
    e.stopPropagation()
    onFavoriteToggle?.()
    setStarAnimating(true)
    setTimeout(() => setStarAnimating(false), 300)
  }

  return (
    <div
      id={id}
      className={`match-card match-card--${status.toLowerCase()}${isNext ? ' match-card--next' : ''}${glowClass}`}
      style={cardMotion(matchId)}
      {...(onClick ? { onClick, role: 'button' as const, tabIndex: 0 } : {})}
    >
      {hasPredicted && <div className="match-card__predicted">✓</div>}

      {home?.logoLarge && (
        <img loading="lazy" decoding="async" className="match-card__watermark match-card__watermark--home" src={home.logoLarge} alt="" style={emblemMotion(matchId, 'home')} />
      )}
      {away?.logoLarge && (
        <img loading="lazy" decoding="async" className="match-card__watermark match-card__watermark--away" src={away.logoLarge} alt="" style={emblemMotion(matchId, 'away')} />
      )}

      {onFavoriteToggle && (
        <div className="match-card__favorites-corner">
          {starlets.length > 0 && (
            <div
              className="match-card__starlets"
              onClick={e => {
                e.stopPropagation()
                onFavoriteClick?.()
              }}
            >
              {starlets.map(s => (
                <span key={s.userId} className="match-card__starlet" title={s.username}>
                  <span className="match-card__starlet-letter">{s.letter}</span>
                </span>
              ))}
              {(() => {
                const overflow = Math.max(0, favoriteCount - starlets.length)
                return overflow > 0 ? <span className="match-card__favorites-more">+{overflow}</span> : null
              })()}
            </div>
          )}

          <button
            className={`match-card__star-btn ${isFavorite ? 'match-card__star-btn--active' : ''}${starAnimating ? ' match-card__star-btn--pop' : ''}`}
            onClick={handleStarToggle}
            aria-label={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
          >
            ★
          </button>
        </div>
      )}

      <div className="match-card__meta">
      <GlassCard>
        {/*<span>{formatDate(date, 'short')}</span>*/}
        {/*<span className="match-card__meta-sep">·</span>*/}
        <span>{formatWeekday(date, 'long')}</span>
        <span className="match-card__meta-sep">·</span>
        <span className="match-card__time">{time}</span>
      </GlassCard>
        </div>

      <div className="match-card__main">
        <div className="match-card__team">
          <span className="match-card__name">{homeTeam}</span>
        </div>

        <div className="match-card__score">
          {status === 'FINISHED' || status === 'LIVE' || status === 'HALFTIME' ? (
            <span className="match-card__score-value">
              {homeScore ?? 0}
              <span className="match-card__score-sep">:</span>
              {awayScore ?? 0}
            </span>
          ) : (
            <span className="match-card__vs">:</span>
          )}
        </div>

        <div className="match-card__team">
          <span className="match-card__name">{awayTeam}</span>
        </div>
      </div>

      <div className="match-card__footer">
        {status !== 'SCHEDULED' && (
          <span className="match-card__status">
            {status === 'LIVE' ? <><span className="match-card__status-dot" /><span>LIVE</span></> : null}
            {status === 'HALFTIME' ? 'ПЕРЕРЫВ' : null}
          </span>
        )}
      </div>
    </div>
  )
}
