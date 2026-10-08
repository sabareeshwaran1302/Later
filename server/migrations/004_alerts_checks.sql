CREATE TABLE alerts (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id integer NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('new', 'reminder_7', 'reminder_1')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  last_attempt_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_id, type)
);

CREATE INDEX alerts_pending_idx ON alerts (created_at) WHERE sent_at IS NULL;

CREATE TABLE checks (
  id serial PRIMARY KEY,
  page_id integer NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  checked_at timestamptz NOT NULL DEFAULT now(),
  result text NOT NULL,
  items_found integer,
  error text
);

CREATE INDEX checks_page_checked_idx ON checks (page_id, checked_at DESC);
