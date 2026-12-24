-- Offers paid for by the seller: a lower price for a limited time, and a lower price for larger quantities.
-- The rules live here, so no screen can save a discount from a price that was never charged.
ALTER TABLE seller_products
  ADD COLUMN deal_paise bigint CHECK (deal_paise > 0),
  ADD COLUMN deal_ends_at timestamptz,
  ADD COLUMN deal_was_paise bigint,
  ADD COLUMN bulk_min integer CHECK (bulk_min BETWEEN 2 AND 9999),
  ADD COLUMN bulk_paise bigint CHECK (bulk_paise > 0),
  ADD CONSTRAINT deal_complete CHECK (num_nonnulls(deal_paise, deal_ends_at, deal_was_paise) IN (0, 3)),
  ADD CONSTRAINT bulk_complete CHECK (num_nonnulls(bulk_min, bulk_paise) IN (0, 2));

CREATE FUNCTION deal_live(sp seller_products) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT sp.deal_paise IS NOT NULL AND sp.deal_ends_at > now() $$;
/* What one unit costs when this many are bought. Every price a customer sees or pays comes from here. */
CREATE FUNCTION unit_price(sp seller_products, quantity integer) RETURNS bigint LANGUAGE sql STABLE AS
  $$ SELECT LEAST(sp.price_paise, CASE WHEN deal_live(sp) THEN sp.deal_paise END, CASE WHEN quantity >= sp.bulk_min THEN sp.bulk_paise END) $$;

-- Every price a listing was really on sale at. Offers have their own rows because they end by themselves.
CREATE TABLE price_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  seller_product_id uuid NOT NULL REFERENCES seller_products(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('price','deal')),
  price_paise bigint NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz
);
CREATE INDEX price_history_offer_idx ON price_history (seller_product_id, starts_at);
-- Anyone may read it. There is no policy for writing, so only the trigger below can add to it.
ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_all ON price_history FOR SELECT USING (true);
-- Earlier prices of existing listings are not known, so their history starts at the last change.
INSERT INTO price_history (seller_product_id, kind, price_paise, starts_at) SELECT id, 'price', price_paise, updated_at FROM seller_products WHERE status = 'active';

/* The lowest price in the last 30 days, earlier offers included. */
CREATE FUNCTION lowest_price(offer uuid) RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT min(price_paise) FROM price_history
  WHERE seller_product_id = offer AND coalesce(ends_at, 'infinity') > greatest(starts_at, now() - interval '30 days') $$;
CREATE FUNCTION time_on_sale(offer uuid) RETURNS interval LANGUAGE sql STABLE AS $$
  SELECT coalesce(sum(least(coalesce(ends_at, now()), now()) - greatest(starts_at, now() - interval '30 days')), interval '0') FROM price_history
  WHERE seller_product_id = offer AND kind = 'price' AND coalesce(ends_at, now()) > now() - interval '30 days' $$;

-- The application turns these messages into sentences (src/server/offers.ts).
CREATE FUNCTION offer_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  low bigint;
  fresh boolean := TG_OP = 'INSERT';
  repriced boolean := false;
BEGIN
  IF NOT fresh THEN
    repriced := NEW.price_paise <> OLD.price_paise;
  END IF;

  IF NEW.deal_paise IS NOT NULL AND (fresh OR NEW.deal_paise IS DISTINCT FROM OLD.deal_paise OR NEW.deal_ends_at IS DISTINCT FROM OLD.deal_ends_at) THEN
    low := least(lowest_price(NEW.id), NEW.price_paise);
    IF NEW.status <> 'active' THEN RAISE EXCEPTION 'deal_not_active' USING ERRCODE = 'EH001'; END IF;
    IF NEW.deal_ends_at IS NULL OR NEW.deal_ends_at <= now() OR NEW.deal_ends_at > now() + interval '30 days' THEN RAISE EXCEPTION 'deal_dates' USING ERRCODE = 'EH001'; END IF;
    IF time_on_sale(NEW.id) < interval '7 days' THEN RAISE EXCEPTION 'deal_too_new' USING ERRCODE = 'EH001'; END IF;
    IF NEW.deal_paise >= low THEN RAISE EXCEPTION 'deal_not_lower' USING ERRCODE = 'EH001', DETAIL = low::text; END IF;
    NEW.deal_was_paise := low;
  ELSIF NEW.deal_paise IS NOT NULL THEN
    NEW.deal_was_paise := least(OLD.deal_was_paise, NEW.price_paise);
    IF NEW.price_paise <= NEW.deal_paise OR (repriced AND NEW.deal_ends_at <= now()) THEN NEW.deal_paise := NULL; END IF;
  END IF;
  IF NEW.deal_paise IS NULL THEN NEW.deal_ends_at := NULL; NEW.deal_was_paise := NULL; END IF;

  IF NEW.bulk_paise >= NEW.price_paise THEN
    IF fresh OR NEW.bulk_paise IS DISTINCT FROM OLD.bulk_paise THEN RAISE EXCEPTION 'bulk_not_lower' USING ERRCODE = 'EH001', DETAIL = NEW.price_paise::text; END IF;
    NEW.bulk_paise := NULL; NEW.bulk_min := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER offer_rules BEFORE INSERT OR UPDATE ON seller_products FOR EACH ROW EXECUTE FUNCTION offer_rules();

CREATE FUNCTION record_price() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  was_active boolean := false;
  same_price boolean := false;
  same_deal boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    was_active := OLD.status = 'active';
    same_price := OLD.price_paise = NEW.price_paise;
    same_deal := OLD.deal_paise IS NOT DISTINCT FROM NEW.deal_paise AND OLD.deal_ends_at IS NOT DISTINCT FROM NEW.deal_ends_at;
  END IF;
  IF was_active AND NEW.status = 'active' AND same_price AND same_deal THEN RETURN NULL; END IF;
  IF NOT (was_active AND NEW.status = 'active' AND same_price) THEN
    UPDATE price_history SET ends_at = now() WHERE seller_product_id = NEW.id AND kind = 'price' AND ends_at IS NULL;
    IF NEW.status = 'active' THEN INSERT INTO price_history (seller_product_id, kind, price_paise) VALUES (NEW.id, 'price', NEW.price_paise); END IF;
  END IF;
  IF NOT (was_active AND NEW.status = 'active' AND same_deal) THEN
    UPDATE price_history SET ends_at = now() WHERE seller_product_id = NEW.id AND kind = 'deal' AND ends_at > now();
    IF NEW.status = 'active' AND deal_live(NEW) THEN INSERT INTO price_history (seller_product_id, kind, price_paise, ends_at) VALUES (NEW.id, 'deal', NEW.deal_paise, NEW.deal_ends_at); END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER record_price AFTER INSERT OR UPDATE ON seller_products FOR EACH ROW EXECUTE FUNCTION record_price();
