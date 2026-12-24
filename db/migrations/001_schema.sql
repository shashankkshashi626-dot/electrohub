-- Ohmnest core schema. Money is stored as integer paise. Rates are basis points (1800 = 18%).

CREATE TABLE roles (name text PRIMARY KEY, description text NOT NULL);
INSERT INTO roles VALUES
  ('customer', 'Shops, saves projects and manages own orders'),
  ('seller', 'Approved supplier managing own listings and orders'),
  ('admin', 'Operates the marketplace');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'customer' REFERENCES roles(name),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (email);
CREATE INDEX users_role_idx ON users (role);

CREATE TABLE user_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  organisation text,
  gstin text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  user_agent text
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE auth_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX auth_tokens_user_idx ON auth_tokens (user_id, purpose);

CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL
);

CREATE TABLE addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Address',
  full_name text NOT NULL,
  phone text NOT NULL,
  line1 text NOT NULL,
  line2 text,
  city text NOT NULL,
  state text NOT NULL,
  pin text NOT NULL CHECK (pin ~ '^[1-9][0-9]{5}$'),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX addresses_user_idx ON addresses (user_id);

-- Catalogue: technical identity, independent of who sells it -------------------------------
CREATE TABLE manufacturers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  website text
);
CREATE UNIQUE INDEX manufacturers_name_key ON manufacturers (lower(name));

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  image text,
  sort integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE sellers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  slug text NOT NULL UNIQUE,
  business_name text NOT NULL,
  contact_person text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  address text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  pin text NOT NULL CHECK (pin ~ '^[1-9][0-9]{5}$'),
  gstin text,
  business_type text NOT NULL,
  website text,
  about text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
  status_reason text,
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sellers_status_idx ON sellers (status);

CREATE TABLE seller_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  kind text NOT NULL,
  file_name text NOT NULL,
  storage_key text NOT NULL,
  mime text NOT NULL,
  size_bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX seller_documents_seller_idx ON seller_documents (seller_id);

CREATE TABLE seller_categories (
  seller_id uuid NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (seller_id, category_id)
);

CREATE TABLE seller_payout_accounts (
  seller_id uuid PRIMARY KEY REFERENCES sellers(id) ON DELETE CASCADE,
  holder_name text NOT NULL,
  bank_name text NOT NULL,
  ifsc text NOT NULL,
  account_encrypted text NOT NULL,
  account_last4 text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  mpn text NOT NULL,
  manufacturer_id uuid NOT NULL REFERENCES manufacturers(id),
  category_id uuid NOT NULL REFERENCES categories(id),
  short_description text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  keywords text NOT NULL DEFAULT '',
  manufacturer_url text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','approved','rejected','removed')),
  review_note text,
  featured boolean NOT NULL DEFAULT false,
  created_by_seller uuid REFERENCES sellers(id),
  search_text text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);
CREATE UNIQUE INDEX products_identity_key ON products (manufacturer_id, lower(mpn)) WHERE status <> 'removed';
CREATE INDEX products_category_idx ON products (category_id) WHERE status = 'approved';
CREATE INDEX products_manufacturer_idx ON products (manufacturer_id);
CREATE INDEX products_status_idx ON products (status);
DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX products_search_idx ON products USING gin (search_text gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_trgm unavailable, search will scan: %', SQLERRM;
END $$;

CREATE TABLE spec_definitions (
  key text PRIMARY KEY,
  label text NOT NULL,
  section text NOT NULL CHECK (section IN ('overview','electrical','mechanical','connectivity','operating')),
  unit text,
  filterable boolean NOT NULL DEFAULT false,
  highlight integer,
  sort integer NOT NULL DEFAULT 0
);

CREATE TABLE product_specifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  spec_key text NOT NULL REFERENCES spec_definitions(key),
  value_text text NOT NULL,
  options text[] NOT NULL DEFAULT '{}',
  num_min double precision,
  num_max double precision,
  source_type text NOT NULL CHECK (source_type IN ('manufacturer','distributor','seller')),
  source_url text,
  source_label text,
  UNIQUE (product_id, spec_key)
);
CREATE INDEX product_specifications_key_idx ON product_specifications (spec_key);

CREATE TABLE product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('photo','illustration')),
  sort integer NOT NULL DEFAULT 0
);
CREATE INDEX product_images_product_idx ON product_images (product_id);

CREATE TABLE product_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('datasheet','application_note','guide','reference','tutorial','manufacturer_doc')),
  title text NOT NULL,
  url text NOT NULL CHECK (url ~ '^https://'),
  publisher text NOT NULL
);
CREATE INDEX product_documents_product_idx ON product_documents (product_id);

-- Offers: what one seller charges for one technical product ---------------------------------
CREATE TABLE seller_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES sellers(id),
  product_id uuid NOT NULL REFERENCES products(id),
  sku text,
  price_paise bigint NOT NULL CHECK (price_paise > 0),
  seller_note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','active','paused','rejected')),
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seller_id, product_id)
);
CREATE INDEX seller_products_product_idx ON seller_products (product_id) WHERE status = 'active';

CREATE TABLE inventory (
  seller_product_id uuid PRIMARY KEY REFERENCES seller_products(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 0 CHECK (low_stock_threshold >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reserved <= quantity)
);

CREATE TABLE shipping_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  name text NOT NULL,
  fee_paise bigint NOT NULL CHECK (fee_paise >= 0),
  free_over_paise bigint CHECK (free_over_paise > 0),
  note text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true
);
CREATE INDEX shipping_methods_seller_idx ON shipping_methods (seller_id);

-- Shopping ----------------------------------------------------------------------------------
CREATE TABLE carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  guest_hash text UNIQUE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((user_id IS NULL) <> (guest_hash IS NULL))
);
CREATE TABLE cart_items (
  cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  seller_product_id uuid NOT NULL REFERENCES seller_products(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 9999),
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cart_id, seller_product_id)
);
CREATE TABLE wishlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE wishlist_items (
  wishlist_id uuid NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (wishlist_id, product_id)
);
CREATE TABLE comparison_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  product_ids uuid[] NOT NULL CHECK (cardinality(product_ids) BETWEEN 2 AND 4),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comparison_lists_user_idx ON comparison_lists (user_id);

CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projects_user_idx ON projects (user_id);
CREATE TABLE bom_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99999),
  group_name text NOT NULL DEFAULT 'Ungrouped',
  designators text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  UNIQUE (project_id, product_id, group_name)
);

-- Orders ------------------------------------------------------------------------------------
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('pending_payment','placed','cancelled')),
  payment_method text NOT NULL CHECK (payment_method IN ('razorpay','cod')),
  contact_name text NOT NULL,
  contact_email text NOT NULL,
  contact_phone text NOT NULL,
  ship_to jsonb NOT NULL,
  subtotal_paise bigint NOT NULL,
  shipping_paise bigint NOT NULL,
  tax_paise bigint NOT NULL,
  tax_mode text NOT NULL CHECK (tax_mode IN ('off','inclusive','exclusive')),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  payment_due_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_customer_idx ON orders (customer_id, created_at DESC);
CREATE INDEX orders_unpaid_idx ON orders (payment_due_at) WHERE status = 'pending_payment';

CREATE TABLE seller_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  order_number text NOT NULL,
  seller_id uuid NOT NULL REFERENCES sellers(id),
  customer_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('awaiting_payment','new','accepted','processing','shipped','delivered','cancelled','return_requested','returned')),
  payment_method text NOT NULL,
  ship_to jsonb NOT NULL,
  shipping_name text NOT NULL,
  subtotal_paise bigint NOT NULL,
  shipping_paise bigint NOT NULL,
  tax_paise bigint NOT NULL,
  total_paise bigint NOT NULL,
  commission_bps integer,
  commission_paise bigint,
  reason text,
  payout_id uuid,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, seller_id)
);
CREATE INDEX seller_orders_seller_idx ON seller_orders (seller_id, created_at DESC);
CREATE INDEX seller_orders_customer_idx ON seller_orders (customer_id);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  seller_order_id uuid NOT NULL REFERENCES seller_orders(id),
  seller_id uuid NOT NULL REFERENCES sellers(id),
  customer_id uuid NOT NULL REFERENCES users(id),
  seller_product_id uuid NOT NULL REFERENCES seller_products(id),
  product_id uuid NOT NULL REFERENCES products(id),
  product_name text NOT NULL,
  mpn text NOT NULL,
  sku text,
  unit_price_paise bigint NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  tax_bps integer,
  tax_paise bigint NOT NULL,
  line_total_paise bigint NOT NULL
);
CREATE INDEX order_items_seller_order_idx ON order_items (seller_order_id);
CREATE INDEX order_items_product_idx ON order_items (product_id);

CREATE TABLE seller_order_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  seller_order_id uuid NOT NULL REFERENCES seller_orders(id),
  status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX seller_order_events_idx ON seller_order_events (seller_order_id);

CREATE TABLE shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_order_id uuid NOT NULL UNIQUE REFERENCES seller_orders(id),
  carrier text NOT NULL,
  tracking_number text NOT NULL,
  tracking_url text,
  shipped_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_order_id uuid NOT NULL UNIQUE REFERENCES seller_orders(id),
  invoice_number text NOT NULL,
  storage_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  customer_id uuid NOT NULL REFERENCES users(id),
  provider text NOT NULL CHECK (provider IN ('razorpay','cod')),
  provider_order_id text UNIQUE,
  provider_payment_id text UNIQUE,
  amount_paise bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('created','captured','failed')),
  test_mode boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  captured_at timestamptz
);
CREATE INDEX payments_order_idx ON payments (order_id);

CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id),
  order_id uuid NOT NULL REFERENCES orders(id),
  seller_order_id uuid REFERENCES seller_orders(id),
  customer_id uuid NOT NULL REFERENCES users(id),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','processing','processed','rejected','failed')),
  reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX refunds_seller_order_key ON refunds (seller_order_id) WHERE status <> 'rejected';

CREATE TABLE payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES sellers(id),
  amount_paise bigint NOT NULL,
  reference text NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE seller_orders ADD FOREIGN KEY (payout_id) REFERENCES payouts(id);

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id),
  user_id uuid NOT NULL REFERENCES users(id),
  order_item_id uuid NOT NULL UNIQUE REFERENCES order_items(id),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL,
  author_name text NOT NULL,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_product_idx ON reviews (product_id) WHERE NOT hidden;

-- Platform ----------------------------------------------------------------------------------
CREATE TABLE tax_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid UNIQUE REFERENCES categories(id) ON DELETE CASCADE,
  rate_bps integer NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000)
);
CREATE UNIQUE INDEX tax_rules_default_key ON tax_rules ((true)) WHERE category_id IS NULL;
CREATE TABLE commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid UNIQUE REFERENCES categories(id) ON DELETE CASCADE,
  rate_bps integer NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000)
);
CREATE UNIQUE INDEX commission_rules_default_key ON commission_rules ((true)) WHERE category_id IS NULL;

CREATE TABLE settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE content_pages (
  slug text PRIMARY KEY,
  title text NOT NULL,
  body text NOT NULL,
  is_draft boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('datasheet','application_note','guide','reference','tutorial','manufacturer_doc')),
  title text NOT NULL,
  url text NOT NULL UNIQUE CHECK (url ~ '^https://'),
  publisher text NOT NULL,
  description text NOT NULL DEFAULT '',
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  href text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE TABLE contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, email text NOT NULL, topic text NOT NULL, message text NOT NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid,
  actor_email text,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE FUNCTION audit_logs_immutable() RETURNS trigger LANGUAGE plpgsql AS
  $$ BEGIN RAISE EXCEPTION 'audit_logs is append-only'; END $$;
CREATE TRIGGER audit_logs_no_change BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
