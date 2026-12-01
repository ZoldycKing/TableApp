'use client'
import { LOGIN_CODE_TTL_MINUTES } from '@/lib/auth-constants'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  consumeMemberCodeAction,
  consumeTotpAction,
  requestMemberLoginAction,
  type LoginIntent,
} from '@/app/auth-actions'
import { ResendCode } from '@/components/resend-code'
import { Button, Segmented, TextField } from '@/components/ui'
import css from './member-login.module.css'

const INTENT_OPTIONS = [
  { value: 'owner', label: 'Своё пространство' },
  { value: 'staff', label: 'Рабочее приложение' },
] as const

export function MemberLogin({
  initialError,
  next,
  initialNowhere = false,
  demo,
}: {
  initialError: string | null
  /** Куда вернуть человека после входа: он пришёл сюда за конкретным делом. */
  next?: string | null
  /** Редирект с `/auth?notice=nowhere` — почта подтверждена, но доступа ещё нет. */
  initialNowhere?: boolean
  /**
   * Только для визуальных скринов вне production (`?demo=` на `/login`):
   * `code` — шаг ввода кода, `code-error` — неверный код.
   */
  demo?: 'code' | 'code-error' | null
}) {
  const router = useRouter()
  const home = next ?? '/app'
  const [email, setEmail] = useState(demo ? 'demo@example.invalid' : '')
  const [code, setCode] = useState(demo === 'code-error' ? '000000' : '')
  const [intent, setIntent] = useState<LoginIntent>('owner')
  const [nowhere, setNowhere] = useState(initialNowhere)
  const [totp, setTotp] = useState(false)
  const [second, setSecond] = useState('')
  const [error, setError] = useState<string | null>(
    demo === 'code-error' ? 'Неверный код. Осталось попыток: 4' : initialError,
  )
  const [fieldError, setFieldError] = useState<string | null>(
    demo === 'code-error' ? 'Неверный код. Осталось попыток: 4' : null,
  )
  const [sent, setSent] = useState<{ hint: string | null } | null>(
    demo === 'code' || demo === 'code-error' ? { hint: null } : null,
  )
  const [pending, startTransition] = useTransition()
  const run = (work: () => Promise<void>) => {
    setError(null)
    setFieldError(null)
    startTransition(async () => {
      try { await work() }
      catch { setError('Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.') }
    })
  }

  if (totp) {
    return (
      <form
        className={css.form}
        onSubmit={(event) => {
          event.preventDefault()
          setError(null)
          setFieldError(null)
          run(async () => {
            const result = await consumeTotpAction(second)
            if (!result.ok) {
              setFieldError(result.error)
              setError(result.error)
            }
            else if (result.go === 'apps') router.push('/my')
            else router.push(home)
          })
        }}
      >
        <h1 className={css.title}>Код из приложения</h1>
        <p className={css.lead}>
          На этой почте включён второй фактор. Введите код из приложения-аутентификатора
          или один из резервных кодов.
        </p>

        <TextField
          id="login-totp"
          label="Код из приложения"
          inputMode="text"
          autoComplete="one-time-code"
          required
          autoFocus
          mono
          value={second}
          onChange={(event) => setSecond(event.target.value)}
          placeholder="123456"
          disabled={pending}
          error={fieldError ?? undefined}
          className={css.codeInput}
        />

        {error && !fieldError ? <p role="alert" className={css.alert}>{error}</p> : null}

        <Button type="submit" variant="primary" loading={pending} style={{ width: '100%' }}>
          Войти
        </Button>
      </form>
    )
  }

  if (nowhere) {
    return (
      <div className={css.form}>
        <h1 className={css.title}>Почта подтверждена</h1>
        <p className={css.lead}>
          Адрес {email || 'из письма'} пока не добавлен ни в одно рабочее приложение. Попросите
          руководителя внести его — после этого вход сработает сам, ничего
          настраивать не нужно.
        </p>
        <Button
          type="button"
          variant="secondary"
          style={{ width: '100%' }}
          onClick={() => {
            setNowhere(false)
            setSent(null)
            setCode('')
            setIntent('owner')
            setError(null)
            setFieldError(null)
          }}
        >
          Создать своё пространство
        </Button>
      </div>
    )
  }

  if (sent) {
    return (
      <form
        className={css.form}
        onSubmit={(event) => {
          event.preventDefault()
          setError(null)
          setFieldError(null)
          run(async () => {
            const result = await consumeMemberCodeAction(code)
            if (!result.ok) {
              setFieldError(result.error)
              setError(result.error)
              return
            }
            if (result.go === 'apps') router.push('/my')
            else if (result.go === 'workspace') router.push(home)
            else if (result.go === 'totp') setTotp(true)
            else setNowhere(true)
          })
        }}
      >
        <h1 className={css.title}>Введите код</h1>
        <p className={css.lead}>
          Отправили код на {email}. Он действует {LOGIN_CODE_TTL_MINUTES} минут. В письме есть и ссылка —
          если открыли его здесь же, достаточно нажать на неё.
        </p>

        {sent.hint ? <p className={css.note}>{sent.hint}</p> : null}

        {/*
          Код принимается только в этом браузере: попытка привязана кукой.
          Поэтому поле показывается сразу здесь, а не на отдельной странице.
        */}
        <TextField
          id="login-code"
          label="Код из письма"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          autoFocus
          mono
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="123456"
          disabled={pending}
          error={fieldError ?? undefined}
          className={css.codeInput}
        />

        {error && !fieldError ? <p role="alert" className={css.alert}>{error}</p> : null}

        <Button type="submit" variant="primary" loading={pending} style={{ width: '100%' }}>
          Войти
        </Button>

        {/*
          Письмо задерживается или теряется в спаме — об этом надо дать
          сказать прямо, а не прятать повторную отправку за «Ввести другой
          адрес». Код при повторе выдаётся новый, старый перестаёт работать.
        */}
        <ResendCode
          busy={pending}
          onResend={async () => {
            const again = await requestMemberLoginAction(email, intent)
            if (!again.ok) {
              setError(again.error)
              setFieldError(again.error)
              return null
            }
            setError(null)
            setFieldError(null)
            setCode('')
            return again.via === 'console'
              ? 'Код напечатан в консоли сервера'
              : `Отправили новый код на ${email}`
          }}
        />

        <Button
          type="button"
          variant="ghost"
          style={{ width: '100%' }}
          onClick={() => {
            setSent(null)
            setCode('')
            setError(null)
            setFieldError(null)
          }}
        >
          Ввести другой адрес
        </Button>
      </form>
    )
  }

  return (
    <form
      className={css.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        setError(null)
        setFieldError(null)
        const trimmed = email.trim()
        if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          setFieldError('Введите корректный адрес почты')
          return
        }
        run(async () => {
          const result = await requestMemberLoginAction(email, intent)
          if (result.ok) setSent({ hint: result.hint })
          else {
            setFieldError(result.error)
            setError(result.error)
          }
        })
      }}
    >
      <h1 className={css.title}>Вход в Scatta</h1>
      <p className={css.lead}>
        Введите почту — пришлём код. Пароль не нужен.
      </p>

      {/*
        Выбор нужен только для незнакомого адреса: иначе сотрудник, зашедший
        не по ссылке приложения, молча заводил себе пустое пространство.
        На доступ выбор не влияет — его даёт список, который ведёт владелец.
      */}
      <Segmented
        label="Куда входите"
        value={intent}
        onValue={(value) => setIntent(value as LoginIntent)}
        options={[...INTENT_OPTIONS]}
        disabled={pending}
        fullWidth
      />

      {/*
        Подпись, а не подсказка внутри поля: подсказка исчезает на первом же
        символе, и человек, вернувшийся к форме, видит адрес без объяснения,
        что это за поле. Читающим с экрана она даёт имя поля.
      */}
      <TextField
        id="login-email"
        label="Ваша почта"
        type="email"
        autoFocus
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="name@example.ru"
        disabled={pending}
        error={fieldError ?? undefined}
        hint={
          fieldError
            ? undefined
            : intent === 'owner'
              ? 'Подойдёт личная или рабочая почта.'
              : 'Укажите почту, на которую вам дали доступ.'
        }
      />

      {error && !fieldError ? <p role="alert" className={css.alert}>{error}</p> : null}

      <Button type="submit" variant="primary" loading={pending} style={{ width: '100%' }}>
        Получить код
      </Button>
    </form>
  )
}
