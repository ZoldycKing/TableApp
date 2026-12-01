/**
 * Чинит демо-приложение для скринов /setup: убирает разделы с битыми viewId
 * (дубли листов импорта), оставляя рабочий раздел «Заявки».
 */
import { spawnSync } from 'node:child_process'

const APP_ID = process.env.SETUP_APP_ID || 'app_27rnh0nsa6ykuppl'
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://tableapp:tableapp@127.0.0.1:5433/tableapp'

const sql = `
DO $$
DECLARE
  app_draft jsonb;
  screens jsonb;
  next_screens jsonb := '[]'::jsonb;
  preferred text;
  screen jsonb;
  view_ok boolean;
  home text;
BEGIN
  SELECT a.draft INTO app_draft FROM apps a WHERE a.id = '${APP_ID}' FOR UPDATE;
  IF app_draft IS NULL THEN
    RAISE EXCEPTION 'fixture app missing %', '${APP_ID}';
  END IF;
  screens := COALESCE(app_draft->'screens', '[]'::jsonb);

  SELECT s->>'sectionId'
  INTO preferred
  FROM jsonb_array_elements(screens) s
  WHERE s->'tab' IS NOT NULL
    AND s->'tab' != 'null'::jsonb
    AND COALESCE(s->'tab'->>'label', '') = 'Заявки'
    AND COALESCE(s->'source'->>'viewId', '') <> ''
    AND EXISTS (SELECT 1 FROM views v WHERE v.id = s->'source'->>'viewId')
  LIMIT 1;

  IF preferred IS NULL THEN
    SELECT COALESCE(s->>'sectionId', s->>'id')
    INTO preferred
    FROM jsonb_array_elements(screens) s
    WHERE s->'tab' IS NOT NULL
      AND s->'tab' != 'null'::jsonb
      AND COALESCE(s->'source'->>'viewId', '') <> ''
      AND EXISTS (SELECT 1 FROM views v WHERE v.id = s->'source'->>'viewId')
    LIMIT 1;
  END IF;

  FOR screen IN SELECT value FROM jsonb_array_elements(screens)
  LOOP
    IF preferred IS NOT NULL THEN
      IF COALESCE(screen->>'sectionId', screen->>'id') = preferred THEN
        next_screens := next_screens || jsonb_build_array(screen);
      END IF;
    ELSE
      view_ok := COALESCE(screen->'source'->>'viewId', '') = ''
        OR EXISTS (SELECT 1 FROM views v WHERE v.id = screen->'source'->>'viewId');
      IF view_ok THEN
        next_screens := next_screens || jsonb_build_array(screen);
      END IF;
    END IF;
  END LOOP;

  IF jsonb_array_length(next_screens) = 0 THEN
    RAISE EXCEPTION 'no valid screens left for %', '${APP_ID}';
  END IF;

  SELECT s->>'id' INTO home
  FROM jsonb_array_elements(next_screens) s
  WHERE s->'tab' IS NOT NULL AND s->'tab' != 'null'::jsonb
  LIMIT 1;
  IF home IS NULL THEN
    home := next_screens->0->>'id';
  END IF;

  app_draft := jsonb_set(jsonb_set(app_draft, '{screens}', next_screens), '{homeScreenId}', to_jsonb(home));
  UPDATE apps
  SET draft = app_draft, updated_at = now()
  WHERE apps.id = '${APP_ID}';

  RAISE NOTICE 'repaired % screens=% home=%', '${APP_ID}', jsonb_array_length(next_screens), home;
END $$;
`

const result = spawnSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-c', sql], {
  encoding: 'utf8',
})
if (result.status !== 0) {
  console.error(result.stdout || '')
  console.error(result.stderr || '')
  process.exit(result.status || 1)
}
console.log((result.stderr || result.stdout || '').trim() || `repaired ${APP_ID}`)
