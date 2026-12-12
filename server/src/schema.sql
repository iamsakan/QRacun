-- Shema baze QRačun. Ukazi so napisani tako, da jih lahko pozenemo veckrat
-- (ob vsakem zagonu streznika), ne da bi karkoli pokvarili.

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Vsaka sprememba na strezniku dobi naslednjo stevilko iz tega zaporedja.
-- Aplikacija si zapomni najvecjo stevilko, ki jo je ze prejela (cursor),
-- in ob naslednji sinhronizaciji zahteva samo novejse spremembe.
CREATE SEQUENCE IF NOT EXISTS change_seq;

-- Podatki s.p. (ena vrstica na uporabnika).
CREATE TABLE IF NOT EXISTS profiles (
  user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data       jsonb NOT NULL,
  updated_at timestamptz NOT NULL,
  version    bigint NOT NULL
);

-- Id stranke in racuna ustvari aplikacija (UUID), zato je kljuc (user_id, id).
CREATE TABLE IF NOT EXISTS customers (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id         text NOT NULL,
  name       text NOT NULL,
  address    text NOT NULL,
  city       text NOT NULL,
  tax_number text NOT NULL DEFAULT '',
  email      text NOT NULL DEFAULT '',
  deleted    boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL,
  version    bigint NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS invoices (
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id           text NOT NULL,
  number       text NOT NULL,
  customer_id  text NOT NULL,
  issue_date   date NOT NULL,
  service_date date NOT NULL,
  due_date     date NOT NULL,
  paid_date    date,
  vat_rate     double precision NOT NULL,
  note         text NOT NULL DEFAULT '',
  items        jsonb NOT NULL,
  deleted      boolean NOT NULL DEFAULT false,
  updated_at   timestamptz NOT NULL,
  version      bigint NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS customers_version_idx ON customers (user_id, version);
CREATE INDEX IF NOT EXISTS invoices_version_idx ON invoices (user_id, version);
