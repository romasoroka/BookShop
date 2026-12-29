-- Фото, додані з адмінки. Фото зі старого сайту лежать статичними файлами в public/photos.
CREATE TABLE photos (key TEXT PRIMARY KEY, type TEXT NOT NULL, body BLOB NOT NULL) WITHOUT ROWID;
