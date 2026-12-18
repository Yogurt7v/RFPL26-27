import { useContext, useState } from 'react'
import { useQueryClient, useQuery } from '@tanstack/react-query'
import { ThemeContext } from '../context/ThemeContext'
import { useAuth } from '../hooks/useAuth'
import { getSecurityQuestion, setSecurityQuestion, SECURITY_QUESTIONS } from '../api/auth'
import { LogoutIcon } from '../components/Icons'
import { PredictionResults } from '../components/PredictionResults'
import { PageWatermark } from '../components/PageWatermark'
import { checkForUpdate } from '../hooks/usePWAUpdate'
import { APP_VERSION } from '../config'

const FONT_SIZE_LABELS: Record<number, string> = {
  1: 'Очень маленький',
  2: 'Маленький',
  3: 'Средний',
  4: 'Большой',
  5: 'Очень большой',
}

type ThemePreference = 'light' | 'dark' | 'system'

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Системная' },
  { value: 'light', label: 'Светлая' },
  { value: 'dark', label: 'Тёмная' },
]

// Хинт обязан брать effectiveTheme, а не theme: при 'system' они расходятся.
const EFFECTIVE_THEME_LABELS: Record<'light' | 'dark', string> = {
  light: 'светлая',
  dark: 'тёмная',
}

export function SettingsPage() {
  const themeCtx = useContext(ThemeContext)
  const { user, logout } = useAuth()
  const queryClient = useQueryClient()
  const [showQuestionForm, setShowQuestionForm] = useState(false)
  const [showSecurity, setShowSecurity] = useState(false)
  const [questionMsg, setQuestionMsg] = useState<string | null>(null)
  const [updateMsg, setUpdateMsg] = useState<string | null>(null)
  const [updateFailed, setUpdateFailed] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)

  const { data: questionSet = false } = useQuery({
    queryKey: ['security-question', user?.username],
    queryFn: () => getSecurityQuestion(user!.username),
    enabled: !!user?.username,
    staleTime: 0,
    retry: 1,
  })
  const hasSecurityQuestion = questionSet !== null && questionSet !== undefined

  if (!themeCtx) return null

  const { theme, effectiveTheme, setThemePreference, fontSize, setFontSize } = themeCtx

  const handleSaveQuestion = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const fd = new FormData(form)
    const question = fd.get('question') as string
    const answer = fd.get('answer') as string
    if (!question || !answer || answer.length < 2) return
    const ok = await setSecurityQuestion(user!.id, question, answer)
    if (ok) {
      setQuestionMsg('Сохранено')
      queryClient.invalidateQueries({ queryKey: ['security-question', user!.username] })
      setShowQuestionForm(false)
    } else {
      setQuestionMsg('Ошибка сохранения')
    }
    setTimeout(() => setQuestionMsg(null), 3000)
  }

  // Ручная проверка обновлений по кнопке под версией.
  //
  // checkForUpdate() намеренно молчит: requestUpdate() глотает сетевые ошибки
  // и выходит тихо, если service worker ещё не зарегистрирован. Никакого
  // «найдена новая версия / не найдена» из неё не придёт — найденное
  // показывает баннер usePWAUpdate.
  //
  // Поэтому признаём честно ровно две ситуации: устройство офлайн или браузер
  // вообще не умеет service worker. В обоих случаях похвастаться нечем, и
  // честное «Проверка не удалась» полезнее безликого «Проверено».
  const handleCheckUpdate = async () => {
    setCheckingUpdate(true)
    await checkForUpdate()
    setCheckingUpdate(false)

    const failed = !navigator.onLine || !('serviceWorker' in navigator)
    setUpdateFailed(failed)
    setUpdateMsg(failed ? 'Проверка не удалась' : 'Проверено')
    setTimeout(() => {
      setUpdateMsg(null)
      setUpdateFailed(false)
    }, 3000)
  }

  return (
    <div className="page">
      <PageWatermark logos={['/favicon/favicon-96x96.png']} />
      <div className="settings">
        <h2 className="settings__title">Настройки</h2>

        <div className="settings-section">
          <div className="settings-section__label">Аккаунт</div>
          {user && (
            <div className="settings-user">
              <span className="settings-user__name">{user.username}</span>
              <button className="settings-user__logout" onClick={logout} title="Выйти">
                <LogoutIcon size={20} />
              </button>
            </div>
          )}
        </div>

        <div className="settings-section">
          <div
            className="settings-section__label settings-section__label--clickable"
            onClick={() => setShowSecurity(!showSecurity)}
          >
            {showSecurity ? '▾' : '▸'} Безопасность
          </div>

          {showSecurity && (
            <>
              <p className="settings-hint" style={{ marginBottom: 'var(--spacing-sm)' }}>
                Контрольный вопрос используется для восстановления пароля
              </p>

              {!showQuestionForm ? (
                <button
                  className="btn btn--primary"
                  onClick={() => setShowQuestionForm(true)}
                >
                  {hasSecurityQuestion ? 'Изменить контрольный вопрос' : 'Задать контрольный вопрос'}
                </button>
              ) : (
                <form className="settings-security-form" onSubmit={handleSaveQuestion}>
                  <select className="input" name="question" defaultValue="">
                    <option value="" disabled>Выберите контрольный вопрос</option>
                    {SECURITY_QUESTIONS.map(q => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                  <input
                    className="input"
                    name="answer"
                    type="text"
                    placeholder="Ответ на вопрос"
                    minLength={2}
                    required
                  />
                  <div className="settings-security-form__actions">
                    <button type="submit" className="btn btn--primary">
                      Сохранить
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={() => setShowQuestionForm(false)}
                    >
                      Отмена
                    </button>
                  </div>
                </form>
              )}

              {questionMsg && (
                <span className="settings-hint" style={{ color: 'var(--color-success)', marginTop: 'var(--spacing-sm)', display: 'block' }}>
                  {questionMsg}
                </span>
              )}
            </>
          )}
        </div>

        <div className="settings-section">
          <div className="settings-section__label">Тема</div>
          <div className="settings-theme-options" role="group" aria-label="Тема оформления">
            {THEME_OPTIONS.map(option => {
              const active = theme === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  className={`settings-theme-option${active ? ' settings-theme-option--active' : ''}`}
                  onClick={() => setThemePreference(option.value)}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
          <span className="settings-hint">Сейчас: {EFFECTIVE_THEME_LABELS[effectiveTheme]}</span>
        </div>

        <div className="settings-section">
          <div className="settings-section__label">Размер шрифта</div>
          <div className="settings-range">
            <input
              type="range"
              min="1"
              max="5"
              step="1"
              value={fontSize}
              onChange={e => setFontSize(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
              className="settings-range__input"
            />
            <div className="settings-range__labels">
              <span className="settings-range__label">1</span>
              <span className="settings-range__label">2</span>
              <span className="settings-range__label">3</span>
              <span className="settings-range__label">4</span>
              <span className="settings-range__label">5</span>
            </div>
          </div>
          <span className="settings-hint">{FONT_SIZE_LABELS[fontSize]}</span>
        </div>
      </div>

      <div className="settings__version">
        Версия {APP_VERSION}
        <button
          type="button"
          className="btn btn--secondary settings__version-check"
          onClick={handleCheckUpdate}
          disabled={checkingUpdate}
        >
          Проверить обновления
        </button>
        {updateMsg && (
          <div
            className={
              updateFailed
                ? 'settings__version-note settings__version-note--error'
                : 'settings__version-note'
            }
          >
            {updateMsg}
          </div>
        )}
      </div>

      {user && <PredictionResults userId={user.id} />}

    </div>
  )
}

export default SettingsPage
