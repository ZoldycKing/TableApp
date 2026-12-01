import { describe, expect, it } from 'vitest'
import { applyTypeCandidate, detectTypeCandidates, detectValueProblems, typeCandidateDoneText, typeCandidateText } from './meaning'

const grid = (rows: string[][]) => rows

describe('detectTypeCandidates', () => {
  it('предлагает телефон, если почти все значения телефоны, и помечает мусорную ячейку', () => {
    const [phone] = detectTypeCandidates(grid([
      ['Имя', 'Телефон'],
      ['Анна', '+7 999 123-45-67'],
      ['Борис', '8 (999) 765-43-21'],
      ['Вера', '+79990001122'],
      ['Глеб', 'нет данных'],
      ['Дарья', '+7 912 000-11-22'],
    ]))
    expect(phone).toMatchObject({ column: 1, columnName: 'Телефон', suggested: 'phone', total: 5, matched: 4 })
    expect(phone!.outliers).toEqual([{ row: 4, col: 1, value: 'нет данных' }])
    expect(typeCandidateText(phone!)).toContain('4 значения из 5 похожи на телефоны')
    expect(typeCandidateText(phone!)).toContain('«нет данных»')
    expect(typeCandidateText(phone!)).toContain('останутся как есть')
  })

  it('предлагает дату и предупреждает, что нераспознанные станут пустыми', () => {
    const [date] = detectTypeCandidates(grid([
      ['Дата'],
      ['01.03.2026'],
      ['15.03.2026'],
      ['20.03.2026'],
      ['очень давно'],
    ]))
    expect(date).toMatchObject({ suggested: 'date', matched: 3, total: 4 })
    expect(typeCandidateText(date!)).toContain('Нераспознанные станут пустыми.')
  })

  it('не предлагает число для кода с ведущим нулём', () => {
    const found = detectTypeCandidates(grid([
      ['Код'],
      ['007'],
      ['008'],
      ['010'],
      ['011'],
    ]))
    expect(found).toEqual([])
  })

  it('не предлагает ничего, если колонка уже распознана', () => {
    expect(detectTypeCandidates(grid([
      ['Сумма'],
      ['10'],
      ['20'],
      ['30'],
    ]))).toEqual([])
  })

  it('предлагает выбор из списка, если одни варианты написаны по-разному', () => {
    const [status] = detectTypeCandidates(grid([
      ['Статус'],
      ['Новый'],
      ['новый'],
      ['Новый'],
      ['В работе'],
      ['в работе'],
      ['Закрыт'],
      ['закрыт'],
      ['Закрыт'],
    ]))
    expect(status).toMatchObject({ suggested: 'single_select', total: 8 })
    expect(status!.choices).toEqual(['Новый', 'Закрыт', 'В работе'])
    expect(status!.outliers.map((cell) => cell.value)).toEqual(['новый', 'в работе', 'закрыт'])
    expect(typeCandidateDoneText(status!, 'accepted')).toBe('Колонка «Статус» — выбор из списка, написание одинаковое.')
  })
})

describe('applyTypeCandidate', () => {
  it('приводит написание к канону только для выбора из списка', () => {
    const source = grid([
      ['Статус'],
      ['Новый'],
      ['новый'],
      ['Новый'],
      ['В работе'],
      ['в работе'],
      ['Закрыт'],
      ['закрыт'],
      ['Закрыт'],
    ])
    const [status] = detectTypeCandidates(source)
    const next = applyTypeCandidate(source, status!)
    expect(next.slice(1).map((row) => row[0])).toEqual(['Новый', 'Новый', 'Новый', 'В работе', 'В работе', 'Закрыт', 'Закрыт', 'Закрыт'])
    expect(source[2]![0]).toBe('новый')
  })

  it('нормализует даты и очищает нераспознанные', () => {
    const source = grid([['Дата'], ['2026-03-01'], ['15.03.2026'], ['20.03.2026'], ['очень давно']])
    const [date] = detectTypeCandidates(source)
    expect(applyTypeCandidate(source, date!).slice(1).map((row) => row[0])).toEqual([
      '01.03.2026',
      '15.03.2026',
      '20.03.2026',
      '',
    ])
  })

  it('нормализует телефоны и оставляет мусор как есть', () => {
    const source = grid([
      ['Телефон'],
      ['8 (999) 123-45-67'],
      ['+79997654321'],
      ['+7 912 000-11-22'],
      ['нет данных'],
      ['9001112233'],
    ])
    const [phone] = detectTypeCandidates(source)
    const next = applyTypeCandidate(source, phone!).slice(1).map((row) => row[0])
    expect(next[0]).toBe('+7 999 123-45-67')
    expect(next[3]).toBe('нет данных')
  })
})

describe('detectValueProblems', () => {
  it('не дублирует смешанные типы и нормализацию для колонки с предложением типа', () => {
    const source = grid([
      ['Товар', 'Телефон'],
      ['Ежедневник', '+7 999 123-45-67'],
      ['Блокнот', '8 (999) 765-43-21'],
      ['Папка', 'нет данных'],
      ['Тетрадь', '+7 912 000-11-22'],
      ['Скотч', '+79990001122'],
    ])
    const issues = detectValueProblems(source)
    expect(issues.filter((issue) => issue.kind === 'mixed_types')).toEqual([])
    expect(issues.filter((issue) => issue.kind === 'phones')).toEqual([])
  })
})
