-- Typhoon Relief & Evacuation Tracker — PostgreSQL schema (idempotent)

CREATE OR REPLACE FUNCTION gen_code(p text) RETURNS text AS $$
  SELECT p || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8))
$$ LANGUAGE sql VOLATILE;

CREATE TABLE IF NOT EXISTS centers (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  barangay    TEXT NOT NULL,
  address     TEXT,
  contact     TEXT,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  capacity    INTEGER NOT NULL CHECK (capacity >= 0),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS households (
  id          SERIAL PRIMARY KEY,
  client_id   UUID UNIQUE,                       -- idempotency key for offline sync
  code        TEXT NOT NULL UNIQUE DEFAULT gen_code('H'),
  head_name   TEXT NOT NULL,
  barangay    TEXT NOT NULL,
  address     TEXT,
  contact     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS residents (
  id           SERIAL PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE DEFAULT gen_code('R'),
  household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  full_name    TEXT NOT NULL,
  birthdate    DATE,
  sex          TEXT CHECK (sex IN ('F', 'M')),
  is_pwd       BOOLEAN NOT NULL DEFAULT false,
  is_pregnant  BOOLEAN NOT NULL DEFAULT false,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS residents_household_idx ON residents(household_id);

-- Seniors (60+) and infants (under 2) are derived from birthdate so they never go stale.
CREATE OR REPLACE VIEW residents_view AS
SELECT x.*, (x.is_senior OR x.is_infant OR x.is_pwd OR x.is_pregnant) AS is_vulnerable
FROM (
  SELECT r.*,
    (r.birthdate IS NOT NULL AND r.birthdate <= (current_date - interval '60 years')) AS is_senior,
    (r.birthdate IS NOT NULL AND r.birthdate >  (current_date - interval '2 years'))  AS is_infant
  FROM residents r
) x;

CREATE TABLE IF NOT EXISTS checkins (
  id              SERIAL PRIMARY KEY,
  client_id       UUID UNIQUE,
  resident_id     INTEGER NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
  center_id       INTEGER NOT NULL REFERENCES centers(id),
  checked_in_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  checked_out_at  TIMESTAMPTZ
);
-- A resident can be in at most one center at a time.
CREATE UNIQUE INDEX IF NOT EXISTS one_active_checkin
  ON checkins(resident_id) WHERE checked_out_at IS NULL;
CREATE INDEX IF NOT EXISTS checkins_center_active_idx
  ON checkins(center_id) WHERE checked_out_at IS NULL;

CREATE TABLE IF NOT EXISTS distributions (
  id              SERIAL PRIMARY KEY,
  client_id       UUID UNIQUE,
  household_id    INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  center_id       INTEGER REFERENCES centers(id),
  item            TEXT NOT NULL,
  quantity        INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  round           TEXT NOT NULL,                  -- e.g. "Day 1" / "2026-12-02 AM"
  distributed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Duplicate-claim guard: one claim per household, item and round.
  UNIQUE (household_id, item, round)
);

-- ---------------------------------------------------------------------------
-- Staff accounts and login sessions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE CHECK (username = lower(username)),
  full_name     TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
  password_hash TEXT NOT NULL,
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Only a SHA-256 hash of each session token is stored, never the token itself.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);