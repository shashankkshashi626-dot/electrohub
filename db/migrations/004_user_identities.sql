-- Accounts at other services that can log in to a user account. The subject is the service's permanent ID, because emails can change.
CREATE TABLE user_identities (
  provider text NOT NULL CHECK (provider IN ('google')),
  subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, subject),
  UNIQUE (user_id, provider)
);
ALTER TABLE user_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_identities FORCE ROW LEVEL SECURITY;
CREATE POLICY privileged ON user_identities USING (app_privileged()) WITH CHECK (app_privileged());
CREATE POLICY owner_read ON user_identities FOR SELECT USING (user_id = app_user());
