/**
 * Безопасный вычислитель простых формул Excel для импорта.
 *
 * Никакого `eval` и никакого чужого кода: только числа, ссылки и диапазоны
 * того же листа, арифметика и короткий список агрегатов. Всё остальное —
 * отказ: человек вводит значение вручную, а не «почти посчиталось».
 */

export type CellValue = number | string | null

export type EvalOk = { ok: true; value: number }
export type EvalFail = { ok: false; reason: string }
export type EvalResult = EvalOk | EvalFail

export type SheetValues = {
  /** Значение ячейки по адресу Excel (`A1`). Пусто — `null`. */
  get(address: string): CellValue
}

const FUNCTIONS: Record<string, string> = {
  SUM: 'SUM',
  СУММ: 'SUM',
  AVERAGE: 'AVERAGE',
  СРЗНАЧ: 'AVERAGE',
  MIN: 'MIN',
  MAX: 'MAX',
  COUNT: 'COUNT',
  СЧЁТ: 'COUNT',
  СЧЕТ: 'COUNT',
  ROUND: 'ROUND',
  ОКРУГЛ: 'ROUND',
}

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'ref'; address: string }
  | { kind: 'range'; start: string; end: string }
  | { kind: 'name'; value: string }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' | '(' | ')' | ',' | ';' }

const REF = /^\$?[A-Z]{1,3}\$?\d{1,7}$/i

/** Адрес без долларов и в верхнем регистре: `$a$1` → `A1`. */
export function normalizeAddress(address: string): string {
  return address.replace(/\$/g, '').toUpperCase()
}

/** Разбор `A1` → столбец и строка (оба с единицы). */
export function parseAddress(address: string): { col: number; row: number } | null {
  const clean = normalizeAddress(address)
  const match = /^([A-Z]{1,3})(\d{1,7})$/.exec(clean)
  if (!match) return null
  const letters = match[1]!
  let col = 0
  for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64)
  const row = Number(match[2])
  if (!Number.isFinite(row) || row < 1 || col < 1) return null
  return { col, row }
}

export function formatAddress(col: number, row: number): string {
  let n = col
  let letters = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    letters = String.fromCharCode(65 + rem) + letters
    n = Math.floor((n - 1) / 26)
  }
  return `${letters}${row}`
}

/** Список адресов диапазона `A1:B2` включительно. */
export function expandRange(start: string, end: string): string[] | null {
  const a = parseAddress(start)
  const b = parseAddress(end)
  if (!a || !b) return null
  const colMin = Math.min(a.col, b.col)
  const colMax = Math.max(a.col, b.col)
  const rowMin = Math.min(a.row, b.row)
  const rowMax = Math.max(a.row, b.row)
  // Защита от чудовищных диапазонов в битом файле.
  if ((colMax - colMin + 1) * (rowMax - rowMin + 1) > 50_000) return null
  const out: string[] = []
  for (let row = rowMin; row <= rowMax; row += 1) {
    for (let col = colMin; col <= colMax; col += 1) out.push(formatAddress(col, row))
  }
  return out
}

function tokenize(source: string): Token[] | null {
  const input = source.trim().replace(/^\uFEFF/, '')
  const body = input.startsWith('=') ? input.slice(1) : input
  const tokens: Token[] = []
  let i = 0

  while (i < body.length) {
    const ch = body[i]!
    if (/\s/.test(ch)) {
      i += 1
      continue
    }
    if ('+-*/(),;'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch as Token extends { kind: 'op'; value: infer V } ? V : never })
      i += 1
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let j = i + 1
      while (j < body.length && /[0-9.]/.test(body[j]!)) j += 1
      const raw = body.slice(i, j)
      if (!/^\d+(\.\d+)?$/.test(raw) && !/^\.\d+$/.test(raw)) return null
      tokens.push({ kind: 'number', value: Number(raw) })
      i = j
      continue
    }
    if (/[A-Za-zА-Яа-яЁё$]/.test(ch)) {
      let j = i + 1
      while (j < body.length && /[A-Za-zА-Яа-яЁё0-9.$]/.test(body[j]!)) j += 1
      const raw = body.slice(i, j)
      // Ссылка на другой лист: `Продажи!E2` или `'Лист 1'!A1` — не умеем.
      if (raw.includes('!') || body[j] === '!') return null
      if (body[j] === ':') {
        let k = j + 1
        while (k < body.length && /[A-Za-z0-9$]/.test(body[k]!)) k += 1
        const end = body.slice(j + 1, k)
        if (!REF.test(raw) || !REF.test(end)) return null
        tokens.push({ kind: 'range', start: normalizeAddress(raw), end: normalizeAddress(end) })
        i = k
        continue
      }
      if (REF.test(raw)) {
        tokens.push({ kind: 'ref', address: normalizeAddress(raw) })
        i = j
        continue
      }
      tokens.push({ kind: 'name', value: raw })
      i = j
      continue
    }
    return null
  }
  return tokens
}

class Parser {
  private pos = 0
  constructor(
    private readonly tokens: Token[],
    private readonly sheet: SheetValues,
    private readonly stack: Set<string>,
  ) {}

  parse(): EvalResult {
    const value = this.expr()
    if (!value.ok) return value
    if (this.pos !== this.tokens.length) return fail('лишние символы в формуле')
    return value
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos]
  }

  private take(): Token | undefined {
    return this.tokens[this.pos++]
  }

  private expr(): EvalResult {
    let left = this.term()
    if (!left.ok) return left
    for (;;) {
      const token = this.peek()
      if (token?.kind !== 'op' || (token.value !== '+' && token.value !== '-')) break
      this.take()
      const right = this.term()
      if (!right.ok) return right
      const next = ok(token.value === '+' ? left.value + right.value : left.value - right.value)
      if (!next.ok) return next
      left = next
    }
    return left
  }

  private term(): EvalResult {
    let left = this.unary()
    if (!left.ok) return left
    for (;;) {
      const token = this.peek()
      if (token?.kind !== 'op' || (token.value !== '*' && token.value !== '/')) break
      this.take()
      const right = this.unary()
      if (!right.ok) return right
      let next: EvalResult
      if (token.value === '/') {
        if (right.value === 0) return fail('деление на ноль')
        next = ok(left.value / right.value)
      } else {
        next = ok(left.value * right.value)
      }
      if (!next.ok) return next
      left = next
    }
    return left
  }

  private unary(): EvalResult {
    if (this.peek()?.kind === 'op' && (this.peek() as { value: string }).value === '+') {
      this.take()
      return this.unary()
    }
    if (this.peek()?.kind === 'op' && (this.peek() as { value: string }).value === '-') {
      this.take()
      const inner = this.unary()
      if (!inner.ok) return inner
      return ok(-inner.value)
    }
    return this.primary()
  }

  private primary(): EvalResult {
    const token = this.peek()
    if (!token) return fail('неожиданный конец формулы')

    if (token.kind === 'number') {
      this.take()
      return ok(token.value)
    }
    if (token.kind === 'ref') {
      this.take()
      return this.readRef(token.address)
    }
    if (token.kind === 'range') {
      return fail('диапазон допустим только как аргумент функции')
    }
    if (token.kind === 'name') {
      this.take()
      return this.call(token.value)
    }
    if (token.kind === 'op' && token.value === '(') {
      this.take()
      const inner = this.expr()
      if (!inner.ok) return inner
      const close = this.take()
      if (!close || close.kind !== 'op' || close.value !== ')') return fail('нет закрывающей скобки')
      return inner
    }
    return fail('не удалось разобрать формулу')
  }

  private call(rawName: string): EvalResult {
    const canon = FUNCTIONS[rawName.toUpperCase()] ?? FUNCTIONS[rawName] ?? null
    // Русские имена уже в таблице; на всякий случай нормализуем ё.
    const mapped = canon ?? FUNCTIONS[rawName.toUpperCase().replace(/Ё/g, 'Е')] ?? null
    if (!mapped) return fail(`функция «${rawName}» не поддерживается`)

    const open = this.take()
    if (!open || open.kind !== 'op' || open.value !== '(') return fail('после имени функции нужны скобки')

    const args: Array<number | number[]> = []
    if (this.peek()?.kind === 'op' && (this.peek() as { value: string }).value === ')') {
      this.take()
    } else {
      for (;;) {
        const arg = this.argument()
        if (!arg.ok) return arg
        args.push(arg.value)
        const next = this.peek()
        if (next?.kind === 'op' && (next.value === ',' || next.value === ';')) {
          this.take()
          continue
        }
        break
      }
      const close = this.take()
      if (!close || close.kind !== 'op' || close.value !== ')') return fail('нет закрывающей скобки')
    }

    return applyFunction(mapped, args)
  }

  private argument(): { ok: true; value: number | number[] } | EvalFail {
    const token = this.peek()
    if (token?.kind === 'range') {
      this.take()
      const addresses = expandRange(token.start, token.end)
      if (!addresses) return fail('слишком большой или неверный диапазон')
      const nums: number[] = []
      for (const address of addresses) {
        const read = this.readRef(address)
        if (!read.ok) return read
        nums.push(read.value)
      }
      return { ok: true, value: nums }
    }
    const value = this.expr()
    if (!value.ok) return value
    return { ok: true, value: value.value }
  }

  private readRef(address: string): EvalResult {
    const key = normalizeAddress(address)
    if (this.stack.has(key)) return fail('циклическая ссылка')
    if (!parseAddress(key)) return fail(`неверный адрес ${address}`)

    const raw = this.sheet.get(key)
    if (raw === null || raw === undefined || raw === '') return ok(0)

    if (typeof raw === 'number') {
      if (!Number.isFinite(raw)) return fail('нечисловое значение')
      return ok(raw)
    }

    const text = String(raw).trim()
    if (text.startsWith('=')) {
      this.stack.add(key)
      const nested = evaluateFormula(text, this.sheet, this.stack)
      this.stack.delete(key)
      return nested
    }
    if (text.startsWith('#')) return fail(`ошибка в ячейке ${key}`)
    if (!/^[+-]?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(text)) return fail(`в ${key} не число`)
    const normalized = Number(text.replace(',', '.'))
    if (!Number.isFinite(normalized)) return fail(`в ${key} не число`)
    return ok(normalized)
  }
}

function applyFunction(name: string, args: Array<number | number[]>): EvalResult {
  const flat = (items: Array<number | number[]>): number[] =>
    items.flatMap((item) => (Array.isArray(item) ? item : [item]))

  switch (name) {
    case 'SUM':
      return ok(flat(args).reduce((sum, n) => sum + n, 0))
    case 'AVERAGE': {
      const nums = flat(args)
      if (nums.length === 0) return fail('нет чисел для среднего')
      return ok(nums.reduce((sum, n) => sum + n, 0) / nums.length)
    }
    case 'MIN': {
      const nums = flat(args)
      if (nums.length === 0) return fail('нет чисел для минимума')
      return ok(Math.min(...nums))
    }
    case 'MAX': {
      const nums = flat(args)
      if (nums.length === 0) return fail('нет чисел для максимума')
      return ok(Math.max(...nums))
    }
    case 'COUNT':
      return ok(flat(args).length)
    case 'ROUND': {
      if (args.length < 1 || args.length > 2) return fail('ROUND ждёт число и необязательную точность')
      const value = args[0]
      const digits = args[1] ?? 0
      if (value === undefined || Array.isArray(value) || Array.isArray(digits)) {
        return fail('ROUND не принимает диапазон')
      }
      const factor = 10 ** digits
      return ok(Math.round(value * factor) / factor)
    }
    default:
      return fail(`функция «${name}» не поддерживается`)
  }
}

function ok(value: number): EvalResult {
  if (!Number.isFinite(value)) return { ok: false, reason: 'не удалось посчитать' }
  return { ok: true, value }
}

function fail(reason: string): EvalFail {
  return { ok: false, reason }
}

/**
 * Посчитать одну формулу относительно значений листа.
 *
 * `stack` — адреса, которые сейчас считаются: так ловятся циклы `A1→B1→A1`.
 */
export function evaluateFormula(formula: string, sheet: SheetValues, stack: Set<string> = new Set()): EvalResult {
  if (/[!']/.test(formula)) return fail('ссылки на другие листы не поддерживаются')
  const tokens = tokenize(formula)
  if (!tokens) return fail('не удалось разобрать формулу')
  if (tokens.length === 0) return fail('пустая формула')
  try {
    return new Parser(tokens, sheet, stack).parse()
  } catch {
    return fail('не удалось посчитать')
  }
}

/** Значение для записи в таблицу: число без лишних хвостов. */
export function formatEvalNumber(value: number): string {
  if (Number.isInteger(value)) return String(value)
  const rounded = Math.round(value * 1e10) / 1e10
  return String(rounded)
}

/**
 * Посчитать пачку ячеек с формулами.
 *
 * Успех кладётся в карту значений; неудача остаётся дыркой — человек вводит
 * значение сам. Циклы между формулами ловятся через общий стек. Уже известные
 * значения (`seed`) не пересчитываются и видны зависимым формулам.
 */
export function evaluatePending(
  pending: readonly { address: string; formula: string }[],
  sheet: SheetValues,
  seed: Record<string, CellValue> = {},
): Record<string, EvalResult> {
  const results: Record<string, EvalResult> = {}
  const formulas = new Map(
    pending.map((cell) => [normalizeAddress(cell.address), cell.formula.replace(/^\s*=\s*/, '')] as const),
  )
  const known = new Map<string, CellValue>()
  for (const [address, value] of Object.entries(seed)) {
    known.set(normalizeAddress(address), value)
  }

  const countingView: SheetValues = {
    get(address) {
      const key = normalizeAddress(address)
      if (known.has(key)) return known.get(key) ?? null
      if (key in results) {
        const got = results[key]!
        return got.ok ? got.value : null
      }
      if (formulas.has(key)) return `=${formulas.get(key)}`
      return sheet.get(key)
    },
  }

  for (const cell of pending) {
    const key = normalizeAddress(cell.address)
    if (known.has(key)) {
      const raw = known.get(key)
      if (typeof raw === 'number' && Number.isFinite(raw)) results[key] = ok(raw)
      else if (typeof raw === 'string' && /^[+-]?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(raw.trim())) {
        results[key] = ok(Number(raw.trim().replace(',', '.')))
      } else {
        results[key] = { ok: true, value: 0 }
      }
      continue
    }
    if (key in results) continue
    const stack = new Set<string>([key])
    const result = evaluateFormula(formulas.get(key) ?? cell.formula, countingView, stack)
    results[key] = result
    if (result.ok) known.set(key, result.value)
  }
  return results
}
