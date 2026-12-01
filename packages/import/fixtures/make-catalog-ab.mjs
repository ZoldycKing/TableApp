/*
 * Фикстуры каталога A+B: битые/запароленные книги и лист со структурой.
 *
 * Запуск из packages/import: node fixtures/make-catalog-ab.mjs
 */
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'
import ExcelJS from 'exceljs'

const dir = fileURLToPath(new URL('.', import.meta.url))

/** OLE magic — Excel с паролем на открытие. */
await writeFile(
  `${dir}password.xls`,
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...Buffer.alloc(64, 0)]),
)

/** Битый ZIP: сигнатура есть, central directory нет. */
await writeFile(`${dir}corrupt.xlsx`, Buffer.from([0x50, 0x4b, 0x03, 0x04, ...Buffer.alloc(32, 7)]))

/** Старый .xls-заглушка (не OLE, не ZIP) — для сообщения формата. */
await writeFile(`${dir}old.xls`, Buffer.from('BIFF-stub-not-a-real-workbook'))

/** Минимальный ZIP с маркерами макросов / сводных / картинок. */
function zipWith(names) {
  const parts = []
  const central = []
  let offset = 0
  for (const name of names) {
    const nameBuf = Buffer.from(name, 'utf8')
    const data = Buffer.from(`stub:${name}`)
    const compressed = deflateRawSync(data)
    const local = Buffer.alloc(30 + nameBuf.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(8, 8) // deflate
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(0, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    nameBuf.copy(local, 30)
    parts.push(local, compressed)

    const cen = Buffer.alloc(46 + nameBuf.length)
    cen.writeUInt32LE(0x02014b50, 0)
    cen.writeUInt16LE(20, 4)
    cen.writeUInt16LE(20, 6)
    cen.writeUInt16LE(0, 8)
    cen.writeUInt16LE(8, 10)
    cen.writeUInt16LE(0, 12)
    cen.writeUInt16LE(0, 14)
    cen.writeUInt32LE(0, 16)
    cen.writeUInt32LE(compressed.length, 20)
    cen.writeUInt32LE(data.length, 24)
    cen.writeUInt16LE(nameBuf.length, 28)
    cen.writeUInt16LE(0, 30)
    cen.writeUInt16LE(0, 32)
    cen.writeUInt16LE(0, 34)
    cen.writeUInt16LE(0, 36)
    cen.writeUInt32LE(0, 38)
    cen.writeUInt32LE(offset, 42)
    nameBuf.copy(cen, 46)
    central.push(cen)
    offset += local.length + compressed.length
  }
  const centralStart = offset
  const centralBody = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(names.length, 8)
  end.writeUInt16LE(names.length, 10)
  end.writeUInt32LE(centralBody.length, 12)
  end.writeUInt32LE(centralStart, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...parts, centralBody, end])
}

await writeFile(
  `${dir}extras.xlsx`,
  zipWith([
    'xl/workbook.xml',
    'xl/vbaProject.bin',
    'xl/pivotTables/pivotTable1.xml',
    'xl/pivotCache/pivotCacheDefinition1.xml',
    'xl/media/image1.png',
    'xl/media/image2.png',
  ]),
)

/** Книга со структурными проблемами каталога B. */
const wb = new ExcelJS.Workbook()
const sheet = wb.addWorksheet('Структура')

// Многострочные / пустые / дублирующиеся заголовки + объединённые ячейки.
sheet.mergeCells('A1:B1')
sheet.getCell('A1').value = 'Отчёт за март'
sheet.addRow(['', '', '']) // пустая
sheet.addRow(['Товар', 'Кол-во', 'Товар', '']) // дубликат + пустой заголовок
sheet.addRow(['Гвозди', 10, 'Шурупы', 5])
sheet.addRow(['Болты', 3, 'Гайки', 8])
sheet.addRow(['', '', '', '']) // пустая строка внутри
sheet.addRow(['Шайбы', 12, 'Заклёпки', 2])
sheet.addRow(['Итого', 25, '', 15]) // строка итогов

// Вторая таблица на том же листе.
sheet.addRow([])
sheet.addRow(['Клиент', 'Сумма'])
sheet.addRow(['ООО «Вектор»', 1000])
sheet.addRow(['Кафе «Пион»', 450])

// Скрытые строка и колонка.
sheet.getRow(5).hidden = true // «Болты»
sheet.getColumn(4).hidden = true

// Второй лист: обычные данные для контраста.
const clean = wb.addWorksheet('Чисто')
clean.addRow(['Имя', 'Город'])
clean.addRow(['Анна', 'Казань'])
clean.addRow(['Борис', 'Тула'])

await wb.xlsx.writeFile(`${dir}structure.xlsx`)

console.log('готово: password.xls, corrupt.xlsx, old.xls, extras.xlsx, structure.xlsx')
