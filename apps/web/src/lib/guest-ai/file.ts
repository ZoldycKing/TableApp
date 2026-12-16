import {
  buildFromCsv,
  buildFromRows,
  explainReadFailure,
  inspectWorkbook,
  probeFile,
  readSheets,
} from '@tableapp/import'
import {
  GUEST_AI_FILE_EXTENSIONS,
  GUEST_AI_MAX_FILE_BYTES,
  guestAiSheetPreviewSchema,
  type GuestAiSheetPreview,
} from '@tableapp/schema'

const ALLOWED = new Set(GUEST_AI_FILE_EXTENSIONS.map(ext => ext.toLowerCase()))

export function guestAiFileExtension(name: string): string | null {
  const lower = name.trim().toLowerCase()
  const match = GUEST_AI_FILE_EXTENSIONS.find(ext => lower.endsWith(ext))
  return match ?? null
}

export function isSpreadsheetName(name: string): boolean {
  return /\.xlsx$/i.test(name) || /\.xlsm$/i.test(name)
}

export function validateGuestAiFile(file: File): { ok: true } | { ok: false; error: string } {
  if (!(file instanceof File)) return { ok: false, error: 'Файл не передан' }
  if (file.size === 0) return { ok: false, error: 'Файл пуст' }
  if (file.size > GUEST_AI_MAX_FILE_BYTES) {
    return { ok: false, error: `Файл больше ${Math.round(GUEST_AI_MAX_FILE_BYTES / (1024 * 1024))} МБ` }
  }
  const ext = guestAiFileExtension(file.name)
  if (!ext || !ALLOWED.has(ext)) {
    return { ok: false, error: 'Допустимы файлы .csv, .tsv, .xls, .xlsx' }
  }
  return { ok: true }
}

function previewFromBuilt(
  sheetName: string,
  built: ReturnType<typeof buildFromRows>,
): GuestAiSheetPreview {
  const columns = built.fields.map(field => field.name).slice(0, 40)
  const sampleRows = built.rows.slice(0, 5).map(row =>
    built.fields.slice(0, 40).map(field => {
      const value = row[field.id]
      if (value == null) return ''
      return String(value).slice(0, 120)
    }),
  )
  return guestAiSheetPreviewSchema.parse({
    sheetName: sheetName.slice(0, 200),
    columns,
    sampleRows,
    rowCount: built.rows.length,
  })
}

export async function buildGuestSheetPreview(
  bytes: Uint8Array,
  filename: string,
): Promise<{ ok: true; preview: GuestAiSheetPreview } | { ok: false; error: string }> {
  try {
    const probe = probeFile(bytes, filename)
    if (probe.fatal) return { ok: false, error: probe.fatal }

    if (!isSpreadsheetName(filename)) {
      const built = buildFromCsv(bytes)
      if (!built.fields.length) return { ok: false, error: 'В файле нет колонок' }
      const base = filename.replace(/\.[^.]+$/, '') || 'Таблица'
      return { ok: true, preview: previewFromBuilt(base, built) }
    }

    const sheets = await inspectWorkbook(bytes)
    const first = sheets.find(sheet => !(sheet.blockers?.length)) ?? sheets[0]
    if (!first) return { ok: false, error: 'В файле нет листов' }
    if (first.blockers?.length) {
      return { ok: false, error: 'Лист нельзя прочитать целиком — уменьшите файл или сохраните как CSV' }
    }

    const [gridSheet] = await readSheets(bytes, [first.name])
    if (!gridSheet?.grid?.length) return { ok: false, error: 'Лист пуст' }

    const built = buildFromRows(gridSheet.grid)
    if (!built.fields.length) return { ok: false, error: 'В листе нет колонок' }
    return { ok: true, preview: previewFromBuilt(first.name, built) }
  } catch (cause) {
    return { ok: false, error: explainReadFailure(cause, bytes) }
  }
}

export function fileToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64')
}

export function base64ToBytes(value: string): Uint8Array {
  return new Uint8Array(Buffer.from(value, 'base64'))
}
