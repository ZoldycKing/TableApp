'use client'

import { useRef, useState } from 'react'
import { Button, Modal } from '@/components/ui'
import styles from './elaya/first-visit.module.css'

export function ImportGuideContent() {
  return (
    <div className={styles.importContent}>
      <ol>
        <li>
          <span>1</span>
          <div>
            <h3>Подготовьте файл</h3>
            <p>Подойдёт Excel или CSV. В Google или Яндекс Таблицах скачайте таблицу в одном из этих форматов.</p>
          </div>
        </li>
        <li>
          <span>2</span>
          <div>
            <h3>Проверьте перед загрузкой</h3>
            <p>Выберите листы и проверьте названия и типы колонок. Исходный файл останется у вас.</p>
          </div>
        </li>
        <li>
          <span>3</span>
          <div>
            <h3>Продолжайте работу в Scatta</h3>
            <p>Редактируйте данные таблицей или по одной записи. На этих же данных можно создать приложение для себя, команды или клиентов.</p>
          </div>
        </li>
      </ol>
      <div className={styles.importNote}>
        <p>Связи с исходным файлом нет: изменения в Excel, Google или Яндекс Таблицах не попадут сюда автоматически.</p>
        <p>Переносятся данные. Формулы Excel и связи между листами нужно настроить заново.</p>
      </div>
    </div>
  )
}

/** An ordinary public link remains usable without JavaScript or in a new tab. */
export function ImportGuideLink({ className }: { className?: string } = {}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLAnchorElement>(null)
  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <>
      <a
        ref={trigger}
        href="/help?article=import"
        className={className ?? styles.guideLink}
        aria-haspopup="dialog"
        onClick={event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
          event.preventDefault()
          setOpen(true)
        }}
      >
        Как перенести свою таблицу
      </a>
      <Modal
        title="Как перенести свою таблицу"
        open={open}
        onClose={close}
        size="lg"
        footer={
          <Button onClick={close} className={styles.importModalCta}>
            Понятно
          </Button>
        }
      >
        <ImportGuideContent />
      </Modal>
    </>
  )
}
