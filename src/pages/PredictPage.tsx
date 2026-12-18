import { useParams, useNavigate } from 'react-router-dom'
import { useMemo } from 'react'
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { PredictionForm, type PredictionFormData } from '../components/PredictionForm'
import { savePrediction, deletePrediction, getPredictionForMatch, getMatchOtherPredictions, type OtherPrediction, type SaveResult, predictionDetailCacheKey } from '../api/predictions'
import { DataStatusChip } from '../components/DataStatusChip'
import { getResults, getCachedResults, getSchedule, getCachedSchedule, type ScheduleEntry, type ResultEntry } from '../api/matches'
import { getStandings, type Standing } from '../api/standings'
import { getTeamLastResults } from '../lib/form'
import { getTeamByName } from '../lib/teams'
import { PageWatermark } from '../components/PageWatermark'
import { useAuth } from '../hooks/useAuth'

function isMatchOpen(match: ScheduleEntry): boolean {
  const matchStart = new Date(`${match.date}T${match.time}:00+03:00`)
  return Date.now() < matchStart.getTime()
}

function isMatchFinished(matchDate: string, matchTime: string): boolean {
  const start = new Date(`${matchDate}T${matchTime}:00+03:00`)
  return Date.now() > start.getTime() + 2 * 60 * 60 * 1000
}

export function PredictPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()

  const goBack = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  // Получаем расписание из Supabase
  const {
    data: matches = [],
    isLoading: isLoadingSchedule,
  } = useQuery({
    queryKey: ['schedule'],
    queryFn: getSchedule,
    staleTime: 5 * 60 * 1000,
    initialData: getCachedSchedule,
    placeholderData: keepPreviousData,
    initialDataUpdatedAt: 0
  })

  const match = matches.find((m: ScheduleEntry) => m.id === matchId)
  const watermarkLogos = match
    ? [
        getTeamByName(match.homeTeam)?.logoLarge,
        getTeamByName(match.awayTeam)?.logoLarge,
      ].filter((logo): logo is string => !!logo)
    : []

  const { data: existingPrediction, isLoading: isLoadingPrediction, error } = useQuery({
    queryKey: ['predictions', 'detail', user?.id, match?.homeTeam, match?.awayTeam, match?.round],
    queryFn: () => getPredictionForMatch(user!.id, match!.homeTeam, match!.awayTeam, match!.round),
    enabled: !!user && !!match,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })

  const resolvedMatchId = existingPrediction?.matchId ?? (match ? parseInt(match.id) : undefined)

  const { data: othersData } = useQuery({
    queryKey: ['predictions', 'others', resolvedMatchId, user?.id],
    queryFn: () => getMatchOtherPredictions(resolvedMatchId!, user!.id),
    enabled: !!resolvedMatchId && !!user,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })

  const { data: allResults = [], isLoading: isLoadingResults } = useQuery({
    queryKey: ['matches', 'results'],
    queryFn: getResults,
    staleTime: 5 * 60 * 1000,
    initialData: getCachedResults,
    placeholderData: keepPreviousData,
    initialDataUpdatedAt: 0
  })

  const { data: standings = [] } = useQuery({
    queryKey: ['standings'],
    queryFn: getStandings,
    staleTime: 5 * 60_000,
  })

  const homePosition = standings.find((s: Standing) => s.teamName === match?.homeTeam)?.position
  const awayPosition = standings.find((s: Standing) => s.teamName === match?.awayTeam)?.position

  const matchScores = useMemo(() => {
    if (!match) return undefined
    const r = allResults.find(
      (m: ResultEntry) => m.homeTeam === match.homeTeam && m.awayTeam === match.awayTeam && m.round === match.round
    )
    return r ? { home: r.homeScore, away: r.awayScore } : undefined
  }, [allResults, match])

  const homeForm = useMemo(
    () => match ? getTeamLastResults(allResults, match.homeTeam) : [],
    [allResults, match],
  )
  const awayForm = useMemo(
    () => match ? getTeamLastResults(allResults, match.awayTeam) : [],
    [allResults, match],
  )

  const initialValues: PredictionFormData | null = existingPrediction
    ? {
        predictedHomeScore: existingPrediction.predictedHomeScore,
        predictedAwayScore: existingPrediction.predictedAwayScore,
        outcome: (existingPrediction.outcome as '1' | 'X' | '2') || null,
        homeGoalsThreshold: existingPrediction.homeGoalsThreshold,
        awayGoalsThreshold: existingPrediction.awayGoalsThreshold,
      }
    : null

  const queryClient = useQueryClient()

  const saveMutation = useMutation({
    mutationFn: (prediction: PredictionFormData) =>
      savePrediction(user!.id, match!.homeTeam, match!.awayTeam, match!.round, prediction),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictions'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () =>
      deletePrediction(user!.id, match!.homeTeam, match!.awayTeam, match!.round),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictions'] })
      goBack()
    },
  })

  const handleSubmit = async (prediction: PredictionFormData): Promise<SaveResult> =>
    saveMutation.mutateAsync(prediction)

  if (isLoadingSchedule && !match) {
    return (
      <div className="page">
        <div className="match-list__loading">Загрузка расписания...</div>
        <button
          className="btn btn--secondary predict-page__back"
          onClick={goBack}
        >
          Назад к матчам
        </button>
      </div>
    )
  }

  if (!match) {
    return (
      <div className="page">
        <p>Матч не найден</p>
        <button onClick={goBack}>Назад к матчам</button>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="page">
        <p>Войдите, чтобы сделать прогноз</p>
        <button onClick={() => navigate('/login')}>Войти</button>
      </div>
    )
  }

  if (isLoadingPrediction) {
    return (
      <div className="page">
        <div className="check check--skeleton">
          <div className="check__header">
            <div className="skeleton" />
          </div>
          <div className="check__match">
            <div className="check__teams">
              <div className="check__team">
                <div className="skeleton check__skeleton-logo" />
                <div className="skeleton check__skeleton-team-name" />
              </div>
              <span className="check__vs">vs</span>
              <div className="check__team check__team--right">
                <div className="skeleton check__skeleton-team-name" />
                <div className="skeleton check__skeleton-logo" />
              </div>
            </div>
          </div>
          <div className="check__skeleton-positions">
            <div className="skeleton check__skeleton-position" />
            <div className="skeleton check__skeleton-position" />
          </div>
          <div className="check__skeleton-form-dots">
            <div className="check__skeleton-dots-row">
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
            </div>
            <div className="check__skeleton-dots-row">
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
              <div className="skeleton check__skeleton-dot" />
            </div>
          </div>
          <div className="check__divider" />
          <div className="check__sections">
            <div className="check__section">
              <div className="check__section-label"><div className="skeleton" /></div>
              <div className="check__skeleton-outcome">
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton" />
              </div>
            </div>
            <div className="check__section">
              <div className="check__section-label"><div className="skeleton" /></div>
              <div className="check__skeleton-score">
                <div className="skeleton" />
                <span className="check__skeleton-score-sep">:</span>
                <div className="skeleton" />
              </div>
            </div>
            <div className="check__section">
              <div className="check__section-label"><div className="skeleton" /></div>
              <div className="check__skeleton-goals-row">
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton" />
              </div>
              <div className="check__skeleton-goals-row">
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton" />
              </div>
            </div>
          </div>
          <div className="check__footer">
            <div className="skeleton check__skeleton-submit" />
          </div>
        </div>
        <button
          className="btn btn--secondary predict-page__back"
          onClick={goBack}
        >
          Назад к матчам
        </button>
      </div>
    )
  }
  if (error) {
    return (
    <div className='page'>
      <div className="prediction-results prediction-results--empty">Ошибка загрузки данных</div>
    </div>)
  }

  const matchClosed = !isMatchOpen(match)
  const finished = isMatchFinished(match.date, match.time)
  const otherPredictions: OtherPrediction[] = othersData?.predictions ?? []
  const otherCount = othersData?.count ?? 0
  const otherNames = othersData?.usernames ?? []
  const scores = matchScores ?? undefined

  if (matchClosed) {
    return (
      <div className="page">
        <PageWatermark logos={watermarkLogos} />
        {initialValues ? (
          <>
            <DataStatusChip
              sources={[{
                queryKey: ['predictions', 'detail', user?.id, match?.homeTeam, match?.awayTeam, match?.round],
                cacheKey: predictionDetailCacheKey(user!.id, match!.round, match!.homeTeam, match!.awayTeam),
              }]}
            />
            <PredictionForm
              homeTeam={match.homeTeam}
              awayTeam={match.awayTeam}
              initialValues={initialValues}
              onSubmit={handleSubmit}
              onSaved={goBack}
              isFinished={finished}
              actualHomeScore={scores?.home ?? null}
              actualAwayScore={scores?.away ?? null}
              points={existingPrediction?.pointsEarned ?? null}
              onDelete={deleteMutation.mutate}
              homeForm={homeForm}
              awayForm={awayForm}
              homeFormLoading={isLoadingResults}
              awayFormLoading={isLoadingResults}
              homePosition={homePosition}
              awayPosition={awayPosition}
            />
          </>
        ) : (
          <div className="predict-missed">
            <div className="predict-missed__score">
              <span>{match.homeTeam}</span>
              {scores?.home != null && scores?.away != null && (
                <span className="predict-missed__score-value">{scores.home}:{scores.away}</span>
              )}
              <span className="predict-missed__vs">vs</span>
              <span>{match.awayTeam}</span>
            </div>
            <p className="predict-missed__text">Вы не сделали прогноз на этот матч.</p>
          </div>
         )}
        <button
            className="btn btn--secondary predict-page__back"
            onClick={goBack}
          >
           Назад к матчам
         </button>

         {otherCount > 0 && !finished && (
           <div className="predict-others">
             <span className="predict-others__dot" />
             <span>{otherNames.join(', ')} {otherCount === 1 ? 'сделал' : 'сделали'} прогноз</span>
           </div>
         )}

          {otherCount > 0 && finished && (
            <div className="predict-others-table">
              <h3 className="predict-others-table__title">Прогнозы других игроков</h3>
              <div className="predict-others-table__header">
                <span>Игрок</span>
                <span>Исход</span>
                <span>Счёт</span>
                <span>Порог</span>
                <span>Очки</span>
              </div>
              {otherPredictions.map((p, i) => (
                <div key={i} className="predict-others-table__row">
                  <span className="predict-others-table__cell">{p.username}</span>
                  <span className="predict-others-table__cell">
                    {p.outcome ? (p.outcome === '1' ? 'П1' : p.outcome === 'X' ? 'Ничья' : 'П2') : '—'}
                  </span>
                  <span className="predict-others-table__cell">
                    {p.predictedHomeScore != null && p.predictedAwayScore != null
                      ? `${p.predictedHomeScore}:${p.predictedAwayScore}`
                      : '—'}
                  </span>
                  <span className="predict-others-table__cell">
                    {formatGoalsThreshold(p, match.homeTeam, match.awayTeam)}
                  </span>
                  <span className="predict-others-table__cell">{p.pointsEarned}</span>
                </div>
              ))}
            </div>
          )}
      </div>
    )
  }

  return (
    <div className="page">
      <PageWatermark logos={watermarkLogos} />
      <DataStatusChip
        sources={[{
          queryKey: ['predictions', 'detail', user?.id, match?.homeTeam, match?.awayTeam, match?.round],
          cacheKey: predictionDetailCacheKey(user!.id, match!.round, match!.homeTeam, match!.awayTeam),
        }]}
      />
      <PredictionForm
        homeTeam={match.homeTeam}
        awayTeam={match.awayTeam}
        initialValues={initialValues}
        onSubmit={handleSubmit}
        onSaved={goBack}
        canEdit
        actualHomeScore={scores?.home ?? null}
        actualAwayScore={scores?.away ?? null}
        onDelete={deleteMutation.mutate}
        homeForm={homeForm}
        awayForm={awayForm}
        homeFormLoading={isLoadingResults}
        awayFormLoading={isLoadingResults}
        homePosition={homePosition}
        awayPosition={awayPosition}
      />
      <button
        className="btn btn--secondary predict-page__back"
        onClick={goBack}
      >
        Назад к матчам
      </button>

      {otherCount > 0 && (
        <div className="predict-others">
          <span className="predict-others__dot" />
          <span>{otherNames.join(', ')} {otherCount === 1 ? 'сделал' : 'сделали'} прогноз</span>
        </div>
      )}
    </div>
  )
}

function formatGoalsThreshold(
  p: OtherPrediction,
  homeTeam: string,
  awayTeam: string
): string {
  const parts: string[] = []
  if (p.homeGoalsThreshold != null) parts.push(`${homeTeam} ≥ ${p.homeGoalsThreshold}`)
  if (p.awayGoalsThreshold != null) parts.push(`${awayTeam} ≥ ${p.awayGoalsThreshold}`)
  return parts.length > 0 ? parts.join(', ') : '—'
}

export default PredictPage
