'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { helpForPath, ownerHelpAction, ownerHelpAppId, OWNER_HELP, OWNER_HELP_EVENT } from '@/lib/owner-help'
import { Button, Modal, TextField } from '@/components/ui'
import { ShellIcon } from './shell/icons'
import css from './apps-workspace.module.css'

export function OwnerHelpButton({
  href,
  children = 'Помощь с этим шагом',
  className,
}: {
  href?: string
  children?: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      className={className ?? css.textLinkButton}
      onClick={() => {
        const query = new URL(href ?? '/help', 'https://tableapp.local').searchParams
        window.dispatchEvent(new CustomEvent(OWNER_HELP_EVENT, {
          detail: { articleId: query.get('article'), appId: query.get('app') },
        }))
      }}
    >
      {children}
    </button>
  )
}

export function OwnerKnowledgeBase({
  context = '',
  appId,
  articleId,
  onNavigate,
  compact = false,
}: {
  context?: string
  appId?: string
  articleId?: string
  onNavigate?: () => void
  compact?: boolean
}) {
  const headingId = useId()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(articleId ?? helpForPath(context)[0] ?? 'start')
  const [showList, setShowList] = useState(!articleId)
  useEffect(() => {
    setSelectedId(articleId ?? helpForPath(context)[0] ?? 'start')
    setShowList(!articleId)
  }, [articleId, context])
  const recommended = helpForPath(context)
  const normalized = query.trim().toLocaleLowerCase('ru-RU')
  const articles = OWNER_HELP
    .filter(article => !normalized || [article.title, article.summary, ...article.steps].join(' ').toLocaleLowerCase('ru-RU').includes(normalized))
    .sort((a, b) => (Number(b.id === articleId) * 2 + Number(recommended.includes(b.id))) - (Number(a.id === articleId) * 2 + Number(recommended.includes(a.id))))
  const selected = OWNER_HELP.find(article => article.id === selectedId) ?? OWNER_HELP[0]!
  const action = ownerHelpAction(selected, appId)

  return (
    <div className={`${css.helpGrid} ${compact ? css.helpGridCompact : ''}`}>
      <div className={`${css.helpNav} ${showList ? '' : css.helpNavHidden}`}>
        <div className={css.helpSearch}>
          <ShellIcon name="search" className={css.helpSearchIcon} />
          <TextField
            label="Найти ответ"
            labelHidden
            type="search"
            role="searchbox"
            aria-label="Найти ответ"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Таблицы, доступ, импорт…"
            className={css.helpSearchField}
          />
        </div>
        <p role="status" className={css.srOnly}>Найдено статей: {articles.length}</p>
        <nav aria-label="Инструкции" className={css.helpArticleList}>
          {articles.map(article => (
            <button
              type="button"
              key={article.id}
              aria-current={article.id === selected.id ? 'page' : undefined}
              onClick={() => {
                setSelectedId(article.id)
                setShowList(false)
              }}
              className={`${css.helpArticle} ${selected.id === article.id ? css.helpArticleActive : ''}`}
            >
              <span>{article.title}</span>
              <ShellIcon name="chevron" className={`${css.helpArticleChevron} ${compact ? '' : css.helpArticleChevronMobile}`} />
            </button>
          ))}
        </nav>
        {!articles.length ? (
          <p className={css.teamFoot}>Попробуйте другое слово: «таблица», «доступ» или «публикация».</p>
        ) : null}
      </div>
      <article aria-labelledby={headingId} className={`${css.helpArticleBody} ${showList ? css.helpArticleBodyHidden : ''}`}>
        <button type="button" onClick={() => setShowList(true)} className={css.helpBack}>
          <ShellIcon name="chevron" className={css.helpBackIcon} />
          Все инструкции
        </button>
        <h3 id={headingId} className={css.helpTitle}>{selected.title}</h3>
        <p className={css.hint}>{selected.summary}</p>
        <ol className={css.helpSteps}>
          {selected.steps.map((step, index) => (
            <li key={step} className={css.helpStep}>
              <span className={css.helpStepNum} aria-hidden>{index + 1}</span>
              <p className={css.helpStepText}>{step}</p>
            </li>
          ))}
        </ol>
        <Link href={action.href} onClick={onNavigate} className={css.helpActionLink}>
          {action.label}
          <ShellIcon name="arrow-right" className="size-4" />
        </Link>
      </article>
    </div>
  )
}

const TOURS = [
  { selector: '[data-guide="start-import"]', title: 'Есть своя таблица?', text: 'Загрузите Excel или CSV. Перед загрузкой проверьте данные и колонки.' },
  { selector: '[data-guide="start-template"]', title: 'Готовый шаблон', text: 'Выберите подходящий шаблон. Таблицы и разделы уже готовы. Во время настройки добавите свои данные.' },
  { selector: '[data-guide="setup-task"]', title: 'Одна задача за раз', text: 'Выполните текущий шаг и сохраните изменения. К предыдущим шагам можно вернуться по названиям сверху.' },
  { selector: '[data-guide="table-mode"]', title: 'Два способа ввода', text: 'Таблица — для ячеек и быстрого ввода. По записям — для формы и длинных описаний. Данные общие.' },
  { selector: '[data-guide="table-data"]', title: 'Данные и новые строки', text: 'Откройте ячейку двойным щелчком или клавишей Enter. Новую строку заполните и сохраните кнопкой «Сохранить строку».' },
  { selector: '[data-guide="preview-roles"]', title: 'Посмотрите глазами пользователя', text: 'Переключайте роли и размер экрана. Для личных записей укажите почту пользователя. Это проверка интерфейса; она никому не выдаёт доступ.' },
  { selector: '[data-guide="app-sections"]', title: 'Основные разделы', text: 'Выберите раздел для проверки. Карточки и формы можно открывать внутри предпросмотра.' },
  { selector: '[data-guide="publish-check"]', title: 'Проверка и публикация', text: 'Публикуйте после проверки данных и доступа. Пользователи получат проверенную версию экранов, а таблицы останутся общими.' },
  { selector: 'main', title: 'Помощь для вашей задачи', text: 'В «Помощи» собраны инструкции для этого раздела. Найдите ответ по слову, например «загрузка», «доступ» или «связь».' },
] as const

function visibleGuideTarget(selector: string): HTMLElement | null {
  const target = document.querySelector<HTMLElement>(selector)
  if (!target?.getClientRects().length || getComputedStyle(target).visibility !== 'visible') return null
  return target
}

export function OwnerHelp() {
  const pathname = usePathname() ?? ''
  const search = useSearchParams().toString()
  const appId = ownerHelpAppId(pathname, new URLSearchParams(search).get('app'))
  const trigger = useRef<HTMLElement | null>(null)
  const guidePanel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [request, setRequest] = useState<{ articleId?: string; appId?: string }>({})
  const [tour, setTour] = useState<(typeof TOURS[number])[]>([])
  const [index, setIndex] = useState(0)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const close = (restoreFocus = true) => {
    setOpen(false)
    if (restoreFocus && trigger.current?.isConnected) trigger.current.focus()
  }

  useEffect(() => {
    const showHelp = (event: Event) => {
      const detail = event instanceof CustomEvent ? event.detail : null
      setRequest({
        articleId: typeof detail?.articleId === 'string' ? detail.articleId : undefined,
        appId: typeof detail?.appId === 'string' ? detail.appId : undefined,
      })
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setTour([])
      setOpen(true)
    }
    window.addEventListener(OWNER_HELP_EVENT, showHelp)
    return () => window.removeEventListener(OWNER_HELP_EVENT, showHelp)
  }, [])

  useEffect(() => {
    close(false)
    setTour([])
    // Path changes close the overlay; focus restore is not needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search])

  useEffect(() => {
    const current = tour[index]
    if (!current) return
    const target = visibleGuideTarget(current.selector)
    if (!target) {
      setTour([])
      return
    }
    target.classList.add('owner-guide-target')
    target.scrollIntoView({ block: 'center', behavior: 'instant' })
    const panelTop = guidePanel.current?.getBoundingClientRect().top ?? window.innerHeight
    const bottom = target.getBoundingClientRect().bottom
    if (bottom > panelTop - 24) window.scrollBy({ top: bottom - panelTop + 32, behavior: 'instant' })
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTour([])
    }
    window.addEventListener('keydown', escape)
    return () => {
      target.classList.remove('owner-guide-target')
      window.removeEventListener('keydown', escape)
    }
  }, [tour, index])

  const start = () => {
    const matched = TOURS.filter(step => step.selector !== 'main' && visibleGuideTarget(step.selector))
    const available = matched.length ? matched : [TOURS[TOURS.length - 1]!]
    close()
    setIndex(0)
    setTour(available)
  }

  return (
    <>
      <Modal
        title="Помощь в Scatta"
        open={open}
        onClose={() => close()}
        size="lg"
        footer={(
          <div className={css.helpModalFoot}>
            <button type="button" onClick={start} className={css.textLinkButton}>
              Показать подсказки на экране
            </button>
            <Link href="/help" onClick={() => close()} className={css.textLink}>
              Открыть базу знаний отдельно
            </Link>
          </div>
        )}
      >
        {open ? (
          <OwnerKnowledgeBase
            compact
            appId={request.appId ?? appId}
            articleId={request.articleId}
            context={pathname}
            onNavigate={close}
          />
        ) : null}
      </Modal>
      {mounted && tour[index] ? createPortal(
        <div
          ref={guidePanel}
          role="region"
          aria-label="Подсказка по экрану"
          className={css.helpGuide}
        >
          <div className={css.helpGuideHead}>
            <p className={css.panelMeta}>Подсказка {index + 1} из {tour.length}</p>
            <button type="button" onClick={() => setTour([])} aria-label="Закрыть гайд" className={css.helpGuideClose}>
              <ShellIcon name="close" />
            </button>
          </div>
          <h2 className={css.teamTitle}>{tour[index]!.title}</h2>
          <p className={css.hint}>{tour[index]!.text}</p>
          <div className={css.helpGuideActs}>
            {index ? (
              <Button type="button" variant="secondary" size="sm" onClick={() => setIndex(index - 1)}>
                Назад
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              onClick={() => (index + 1 < tour.length ? setIndex(index + 1) : setTour([]))}
            >
              {index + 1 < tour.length ? 'Дальше' : 'Понятно'}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setTour([])}>
              Пропустить
            </Button>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
