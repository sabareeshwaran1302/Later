CREATE TABLE items (
  id serial PRIMARY KEY,
  page_id integer NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  title text NOT NULL,
  link text NOT NULL,
  fingerprint text NOT NULL,
  deadline_hint date,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  UNIQUE (page_id, fingerprint)
);

CREATE INDEX items_page_active_idx ON items (page_id) WHERE removed_at IS NULL;

CREATE TABLE user_items (
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id integer NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'saved', 'applied', 'ignored')),
  deadline date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

CREATE INDEX user_items_item_idx ON user_items (item_id);
