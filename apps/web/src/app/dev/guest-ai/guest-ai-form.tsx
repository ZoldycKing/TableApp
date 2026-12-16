'use client'

import { useEffect, useState } from 'react'

type DraftResult = {
  draftId: string
  claimToken: string
  loginPath: string
  reply: { message: string }
  hasFile: boolean
}

export function DevGuestAiForm() {
  const [text, setText] = useState('Собери учёт заявок с колонками из таблицы')
  const [file, setFile] = useState<File | null>(null)
  const [startedAt] = useState(() => new Date(Date.now() - 3_500).toISOString())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<DraftResult | null>(null)

  useEffect(() => {
    document.title = 'Dev · Guest AI draft'
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const body = new FormData()
      body.set('text', text)
      body.set('startedAt', startedAt)
      body.set('company_url', '')
      if (file) body.set('file', file)
      const response = await fetch('/api/guest-ai/draft', { method: 'POST', body })
      const json = await response.json() as { ok: boolean; error?: string; draft?: DraftResult }
      if (!json.ok || !json.draft) {
        setError(json.error || `Ошибка ${response.status}`)
        return
      }
      setResult(json.draft)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Сеть недоступна')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main style={{ maxWidth: 640, margin: '40px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 22, marginBottom: 8 }}>Guest AI draft (dev)</h1>
      <p style={{ marginBottom: 24, opacity: 0.75 }}>
        Публичный API без лендинга. После ответа перейдите по loginPath — после входа откроется конструктор с чатом.
      </p>
      <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
        <label style={{ display: 'grid', gap: 4 }}>
          <span>Запрос</span>
          <textarea
            value={text}
            onChange={event => setText(event.target.value)}
            rows={4}
            style={{ padding: 10, font: 'inherit' }}
            required
          />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span>Файл (.csv / .tsv / .xlsx)</span>
          <input
            type="file"
            accept=".csv,.tsv,.xls,.xlsx"
            onChange={event => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        <input type="text" name="company_url" defaultValue="" tabIndex={-1} autoComplete="off" style={{ display: 'none' }} aria-hidden />
        <button type="submit" disabled={busy} style={{ padding: '10px 16px', font: 'inherit', cursor: 'pointer' }}>
          {busy ? 'Отправляем…' : 'Создать черновик'}
        </button>
      </form>
      {error ? <p role="alert" style={{ marginTop: 16, fontWeight: 600 }}>{error}</p> : null}
      {result ? (
        <section style={{ marginTop: 24, display: 'grid', gap: 8 }}>
          <h2 style={{ fontSize: 16 }}>Ответ ИИ</h2>
          <p style={{ whiteSpace: 'pre-wrap', padding: 12, border: '1px solid currentColor', borderRadius: 8, opacity: 0.95 }}>
            {result.reply.message}
          </p>
          <p style={{ fontSize: 13, opacity: 0.8 }}>
            draftId: <code>{result.draftId}</code>
            {result.hasFile ? ' · файл приложен' : ''}
          </p>
          <p>
            <a href={result.loginPath}>Войти и открыть конструктор</a>
            {' · '}
            <a href={`/guest-ai/continue?draftId=${encodeURIComponent(result.draftId)}&claimToken=${encodeURIComponent(result.claimToken)}`}>
              Continue (если уже вошли)
            </a>
          </p>
        </section>
      ) : null}
    </main>
  )
}
