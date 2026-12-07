CREATE TABLE IF NOT EXISTS invitations (
  digest TEXT PRIMARY KEY, channel TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_states (
  digest TEXT PRIMARY KEY, channel TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS connections (
  channel TEXT PRIMARY KEY, encrypted_token TEXT NOT NULL, connected_at INTEGER NOT NULL
);
