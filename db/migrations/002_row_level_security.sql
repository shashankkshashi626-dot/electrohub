-- The application sets these per transaction (see src/server/db.ts). With no context set,
-- every private table reads as empty, so a forgotten check fails closed.
CREATE FUNCTION app_role() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT coalesce(current_setting('app.role', true), '') $$;
CREATE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
CREATE FUNCTION app_seller() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.seller_id', true), '')::uuid $$;
CREATE FUNCTION app_guest() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.guest', true), '') $$;
CREATE FUNCTION app_privileged() RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT app_role() IN ('admin', 'system') $$;

DO $$
DECLARE t text;
BEGIN
  -- Rows owned by one user
  FOREACH t IN ARRAY ARRAY['addresses','wishlists','comparison_lists','projects','notifications','user_profiles'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY owner ON %I USING (app_privileged() OR user_id = app_user()) WITH CHECK (app_privileged() OR user_id = app_user())', t);
  END LOOP;
  -- Rows owned by one seller
  FOREACH t IN ARRAY ARRAY['seller_documents','seller_payout_accounts','payouts'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY owner ON %I USING (app_privileged() OR seller_id = app_seller()) WITH CHECK (app_privileged() OR seller_id = app_seller())', t);
  END LOOP;
  -- Readable by anyone, writable only by the owning seller
  FOREACH t IN ARRAY ARRAY['seller_products','shipping_methods'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY read_all ON %I FOR SELECT USING (true)', t);
    EXECUTE format('CREATE POLICY own_insert ON %I FOR INSERT WITH CHECK (app_privileged() OR seller_id = app_seller())', t);
    EXECUTE format('CREATE POLICY own_update ON %I FOR UPDATE USING (app_privileged() OR seller_id = app_seller()) WITH CHECK (app_privileged() OR seller_id = app_seller())', t);
    EXECUTE format('CREATE POLICY own_delete ON %I FOR DELETE USING (app_privileged() OR seller_id = app_seller())', t);
  END LOOP;
  -- Order records: the customer and the seller may read, only trusted server code may write
  FOREACH t IN ARRAY ARRAY['orders','seller_orders','order_items','payments','refunds','shipments','invoices','seller_order_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY privileged ON %I USING (app_privileged()) WITH CHECK (app_privileged())', t);
  END LOOP;
END $$;

CREATE POLICY customer_read ON orders FOR SELECT USING (customer_id = app_user());
CREATE POLICY customer_read ON payments FOR SELECT USING (customer_id = app_user());
CREATE POLICY customer_read ON refunds FOR SELECT USING (customer_id = app_user());
CREATE POLICY party_read ON seller_orders FOR SELECT
  USING (customer_id = app_user() OR (seller_id = app_seller() AND status <> 'awaiting_payment'));
CREATE POLICY party_read ON order_items FOR SELECT USING (customer_id = app_user() OR seller_id = app_seller());
CREATE POLICY party_read ON shipments FOR SELECT USING (EXISTS (SELECT 1 FROM seller_orders so WHERE so.id = seller_order_id));
CREATE POLICY party_read ON invoices FOR SELECT USING (EXISTS (SELECT 1 FROM seller_orders so WHERE so.id = seller_order_id));
CREATE POLICY party_read ON seller_order_events FOR SELECT USING (EXISTS (SELECT 1 FROM seller_orders so WHERE so.id = seller_order_id));

ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory FORCE ROW LEVEL SECURITY;
CREATE POLICY read_all ON inventory FOR SELECT USING (true);
CREATE POLICY own_insert ON inventory FOR INSERT WITH CHECK (app_privileged() OR EXISTS (SELECT 1 FROM seller_products sp WHERE sp.id = seller_product_id AND sp.seller_id = app_seller()));
CREATE POLICY own_update ON inventory FOR UPDATE USING (app_privileged() OR EXISTS (SELECT 1 FROM seller_products sp WHERE sp.id = seller_product_id AND sp.seller_id = app_seller()));

ALTER TABLE carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE carts FORCE ROW LEVEL SECURITY;
CREATE POLICY owner ON carts USING (app_privileged() OR user_id = app_user() OR guest_hash = app_guest())
  WITH CHECK (app_privileged() OR user_id = app_user() OR guest_hash = app_guest());
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items FORCE ROW LEVEL SECURITY;
CREATE POLICY owner ON cart_items USING (EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_id))
  WITH CHECK (EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_id));
ALTER TABLE wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE wishlist_items FORCE ROW LEVEL SECURITY;
CREATE POLICY owner ON wishlist_items USING (EXISTS (SELECT 1 FROM wishlists w WHERE w.id = wishlist_id))
  WITH CHECK (EXISTS (SELECT 1 FROM wishlists w WHERE w.id = wishlist_id));
ALTER TABLE bom_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE bom_items FORCE ROW LEVEL SECURITY;
CREATE POLICY owner ON bom_items USING (EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id))
  WITH CHECK (EXISTS (SELECT 1 FROM projects p WHERE p.id = project_id));

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY append ON audit_logs FOR INSERT WITH CHECK (true);
CREATE POLICY admin_read ON audit_logs FOR SELECT USING (app_privileged());
