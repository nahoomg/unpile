CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  sign_key TEXT NOT NULL,
  hpke_key BLOB NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  push_endpoint TEXT,
  newmail_payload BLOB,
  newmail_sent_at INTEGER
);

CREATE TABLE usage_device (
  day TEXT NOT NULL,
  device_id TEXT NOT NULL,
  docs INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, device_id)
);

CREATE TABLE usage_global (
  day TEXT PRIMARY KEY,
  nano_usd INTEGER NOT NULL DEFAULT 0,
  docs INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE reminders (
  device_id TEXT NOT NULL,
  id TEXT NOT NULL,
  send_at INTEGER NOT NULL,
  payload BLOB NOT NULL,
  ttl INTEGER NOT NULL,
  urgency TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, id)
);
CREATE INDEX reminders_due ON reminders (send_at);

CREATE TABLE intake (
  token TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX intake_device ON intake (device_id);

CREATE TABLE mail (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  size INTEGER NOT NULL,
  received_at INTEGER NOT NULL
);
CREATE INDEX mail_device ON mail (device_id, received_at);
