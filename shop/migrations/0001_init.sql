CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price > 0),                  -- у грошах (1 zł = 100)
  discount REAL NOT NULL DEFAULT 0 CHECK (discount BETWEEN 0 AND 100),
  best INTEGER NOT NULL DEFAULT 0,
  kids INTEGER NOT NULL DEFAULT 0,
  available INTEGER NOT NULL DEFAULT 1,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  images TEXT NOT NULL DEFAULT '[]'                          -- JSON: [{"url","thumb"}], перше фото головне
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_key TEXT UNIQUE,                                    -- захист від подвійного надсилання
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  total INTEGER NOT NULL,
  items TEXT NOT NULL                                        -- JSON: знімок назв і цін на момент замовлення
);
