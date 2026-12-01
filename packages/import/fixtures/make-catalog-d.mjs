/*
 * Фикстура каталога D «смысл»: колонки-кандидаты в тип и отмена.
 *
 * Запуск из packages/import: node fixtures/make-catalog-d.mjs
 */
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'

const dir = fileURLToPath(new URL('.', import.meta.url))

const wb = new ExcelJS.Workbook()
const sheet = wb.addWorksheet('Клиенты')

sheet.addRow(['Клиент', 'Телефон', 'Дата визита', 'Сумма', 'Email', 'Статус', 'Код'])
sheet.addRow([' Анна Смирнова ', '+7 999 123-45-67', '24.11.2026', '1 200 ₽', 'anna@mail.ru', 'Новый', '007'])
sheet.addRow(['Борис Ильин', '8 (999) 765-43-21', '2026-11-25', '3,50', 'boris@mail.ru', 'в работе', '008'])
sheet.addRow(['Вера Кравец', '+79990001122', '26.11.2026', '1500', 'vera@mail.ru', 'новый', '010'])
sheet.addRow(['Глеб Орлов', 'нет данных', '27.11.2026', '800', 'gleb@mail.ru', 'Закрыт', '011'])
sheet.addRow(['Дарья Лис', '+7 912 000-11-22', 'послезавтра', '950', 'daria@mail.ru', 'Новый', '012'])
sheet.addRow(['Егор Титов', '+7 912 000-11-23', '28.11.2026', '—', 'egor-mail.ru', 'В работе', '013'])
sheet.addRow(['Жанна Фомина', '8 900 111 22 33', '29.11.2026', '2 400', 'zhanna@mail.ru', 'Закрыт', '014'])
sheet.addRow(['Зоя Ким', '+7 900 111-22-44', '30.11.2026', '600', 'zoya@mail.ru', 'в работе', '015'])
sheet.addRow(['Илья Нестеров', '+7 900 111-22-45', '01.12.2026', '3 100', 'ilya@mail.ru', 'Новый', '016'])
sheet.addRow(['Кира Полякова', '+7 900 111-22-46', '02.12.2026', '480', 'kira@mail.ru', 'закрыт', '017'])
sheet.addRow(['Лев Жуков', '+7 900 111-22-47', '03.12.2026', '2 050', 'lev@mail.ru', 'Закрыт', '018'])
sheet.addRow(['Мария Белова', '+7 900 111-22-48', '04.12.2026', '1 100', 'maria@mail.ru', 'Новый', '019'])

await wb.xlsx.writeFile(`${dir}meaning.xlsx`)
console.log('готово: meaning.xlsx')
