-- Projects that makers share with everyone. Each is a separate copy of a private project, so private notes stay private
-- and nothing changes in public until an administrator has approved it.
CREATE TABLE shared_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text NOT NULL,
  description text NOT NULL,
  maker_name text NOT NULL,
  image_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','removed')),
  review_note text,
  revision integer NOT NULL DEFAULT 1,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX shared_projects_status_idx ON shared_projects (status, reviewed_at DESC);
CREATE INDEX shared_projects_user_idx ON shared_projects (user_id);

CREATE TABLE shared_project_parts (
  shared_id uuid NOT NULL REFERENCES shared_projects(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99999),
  PRIMARY KEY (shared_id, product_id)
);

ALTER TABLE shared_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_projects FORCE ROW LEVEL SECURITY;
CREATE POLICY read_approved ON shared_projects FOR SELECT USING (status = 'approved' OR app_privileged() OR user_id = app_user());
-- A maker can only ever save a project as waiting for approval.
CREATE POLICY own_insert ON shared_projects FOR INSERT
  WITH CHECK (app_privileged() OR (user_id = app_user() AND status = 'pending' AND EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id AND p.user_id = app_user())));
CREATE POLICY own_update ON shared_projects FOR UPDATE USING (app_privileged() OR user_id = app_user())
  WITH CHECK (app_privileged() OR (user_id = app_user() AND status = 'pending'));
CREATE POLICY own_delete ON shared_projects FOR DELETE USING (app_privileged() OR user_id = app_user());

ALTER TABLE shared_project_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_project_parts FORCE ROW LEVEL SECURITY;
CREATE POLICY read_with_project ON shared_project_parts FOR SELECT USING (EXISTS (SELECT 1 FROM shared_projects s WHERE s.id = shared_id));
CREATE POLICY own_write ON shared_project_parts
  USING (app_privileged() OR EXISTS (SELECT 1 FROM shared_projects s WHERE s.id = shared_id AND s.user_id = app_user() AND s.status = 'pending'))
  WITH CHECK (app_privileged() OR EXISTS (SELECT 1 FROM shared_projects s WHERE s.id = shared_id AND s.user_id = app_user() AND s.status = 'pending'));
