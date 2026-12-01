/*
 * Фикстура каталога C: значения на шаге «Проверка».
 *
 * Запуск из packages/import: node fixtures/make-catalog-c.mjs
 */
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'

const dir = fileURLToPath(new URL('.', import.meta.url))

const wb = new ExcelJS.Workbook()
const sheet = wb.addWorksheet('Значения')

sheet.addRow(['Имя', 'Дата', 'Сумма', 'Телефон', 'Примечание', 'Код', 'Статус'])
sheet.addRow(['Анна', '2024-11-24', '1 200 ₽', '8 (999) 123-45-67', 'ок', 42, 'новый'])
sheet.addRow(['Борис', '24/11/2024', '3,50', '+7-900-111-22-33', 'текст', 'abc', 'в работе'])
sheet.addRow(['Анна', '2024-11-24', '1 200 ₽', '8 (999) 123-45-67', 'ок', 42, 'новый']) // дубль
sheet.addRow(['Кира', '24.11.2024', 1500, '9001112233', 'норма', 7, '#REF!'])
sheet.addRow(['Дина', '2024.11.24', '$99', '8 900 111 22 33', 'ещё', 'X1', '#N/A'])
sheet.addRow(['Егор', '2024/11/24', '12%', '7 (495) 111-22-33', 'два  пробела', 100, 'готово'])

// Лишние пробелы: таб и двойной пробел внутри — ExcelJS не срезает.
sheet.getCell('E2').value = 'ок\t'
sheet.getCell('E7').value = 'два  пробела'

// Текстовые ошибки формул (не Excel-error), чтобы остались на шаге «Проверка»
// после политики blank для настоящих error-ячеек.
sheet.getCell('G5').value = '#REF!'
sheet.getCell('G6').value = '#N/A'

await wb.xlsx.writeFile(`${dir}values.xlsx`)
console.log('готово: values.xlsx')
