-- Пароль адмінки, змінений в інтерфейсі (лише хеш). Поки рядка немає, діє секрет ADMIN_PASSWORD.
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
