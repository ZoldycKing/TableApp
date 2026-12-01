import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Logo } from '@/components/marketing/logo'
import { TemplateIcon } from '@/components/template-icon'
import { MemberLogin } from '@/components/member-login'
import { safeNext } from '@/lib/safe-next'
import { findStarter, TEMPLATES } from '@/lib/templates/catalog'
import { currentMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'
import css from './login.module.css'

export const dynamic = 'force-dynamic'
/*
 * В поиске этой странице делать нечего: за ней рабочее пространство.
 * Запрет в robots.txt обход закрывает, но не индексацию — адрес, на который
 * кто-то сослался, попадает в выдачу и без обхода. Отказ говорится здесь.
 */
export const metadata = { title: 'Вход', ...PRIVATE_PAGE }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; notice?: string; demo?: string }>
}) {
  const { error, next, notice, demo: demoRaw } = await searchParams
  const target = safeNext(next)
  if (await currentMember()) redirect(target ?? '/app')

  /*
   * Человек пришёл со страницы шаблона: скажем, чем закончится вход.
   * Идентификатор проверяем по каталогу — в адресе может стоять что угодно.
   */
  const previousChoice = TEMPLATES.find(
    (template) => target === `/templates?take=${template.id}`,
  )
  const chosen = findStarter(previousChoice?.id) ?? previousChoice
  const demo =
    process.env.NODE_ENV !== 'production' && (demoRaw === 'code' || demoRaw === 'code-error')
      ? demoRaw
      : null

  return (
    <div className={`platform-surface ${css.page}`}>
      <div className={css.shell}>
        <Link href="/" className={css.brand}>
          <Logo height={34} />
        </Link>

        {chosen ? (
          <div className={css.templateNote}>
            <TemplateIcon id={chosen.id} className="size-8 shrink-0" />
            <p>
              Продолжите с шаблоном <strong>«{chosen.name}»</strong> после входа.
            </p>
          </div>
        ) : null}

        <div className={css.panel}>
          <MemberLogin
            initialError={error ?? null}
            next={target}
            initialNowhere={notice === 'nowhere'}
            demo={demo}
          />
        </div>

        <p className={css.legal}>
          Продолжая, вы соглашаетесь с{' '}
          <Link href="/legal/terms">условиями использования</Link>
          {' '}и{' '}
          <Link href="/legal/privacy">обработкой персональных данных</Link>
          .
        </p>
      </div>
    </div>
  )
}
