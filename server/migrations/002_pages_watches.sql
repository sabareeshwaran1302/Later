CREATE TABLE pages (
  id serial PRIMARY KEY,
  url text NOT NULL,
  selector text NOT NULL,
  title text,
  interval_minutes integer NOT NULL DEFAULT 60 CHECK (interval_minutes BETWEEN 15 AND 1440),
  next_check_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'needs_attention')),
  fail_count integer NOT NULL DEFAULT 0,
  last_checked_at timestamptz,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (url, selector)
);

CREATE TABLE watches (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  page_id integer NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  keywords text NOT NULL DEFAULT '',
  paused boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, page_id)
);

CREATE INDEX watches_page_id_idx ON watches (page_id);
CREATE INDEX pages_due_idx ON pages (next_check_at) WHERE status = 'active';
