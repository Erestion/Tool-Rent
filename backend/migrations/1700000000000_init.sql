-- Up Migration
CREATE TYPE user_role AS ENUM ('user', 'staff', 'admin');
CREATE TYPE tool_status AS ENUM ('pending', 'active', 'rejected', 'inactive');

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role          user_role NOT NULL DEFAULT 'user',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE tools (
  id            SERIAL PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id   INTEGER NOT NULL REFERENCES categories(id),
  title         VARCHAR(150) NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  price_per_day NUMERIC(10,2) NOT NULL CHECK (price_per_day > 0),
  deposit       NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (deposit >= 0),
  city          VARCHAR(100) NOT NULL,
  status        tool_status NOT NULL DEFAULT 'pending',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tools_category ON tools(category_id);
CREATE INDEX idx_tools_city ON tools(city);
CREATE INDEX idx_tools_status ON tools(status);

CREATE TABLE tool_photos (
  id       SERIAL PRIMARY KEY,
  tool_id  INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
  url      TEXT NOT NULL,
  position SMALLINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_tool_photos_tool ON tool_photos(tool_id);

-- Down Migration
DROP TABLE tool_photos;
DROP TABLE tools;
DROP TABLE categories;
DROP TABLE users;
DROP TYPE tool_status;
DROP TYPE user_role;
