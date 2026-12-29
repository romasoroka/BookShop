-- Опубліковані версії вмісту сайту. Діє остання; поки таблиця порожня, діє DEFAULT_SITE з shared/site.ts.
-- Чернетка лежить у settings під ключем site_draft.
CREATE TABLE site_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, data TEXT NOT NULL);
