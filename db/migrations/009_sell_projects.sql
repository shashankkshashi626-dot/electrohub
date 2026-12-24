-- Projects are sold as one item. Each approved project has a hidden product record, so the cart, stock, orders,
-- invoices, returns and reviews work exactly as they do for parts. It never appears in the parts catalogue.
ALTER TABLE products ADD COLUMN kind text NOT NULL DEFAULT 'part' CHECK (kind IN ('part','project'));

-- Tax and commission can be set for this category. It stays inactive, which keeps it out of the shop's category pages.
INSERT INTO categories (slug, name, description, sort, active) VALUES ('projects', 'Projects', 'Finished projects made by sellers.', 100, false) ON CONFLICT DO NOTHING;
INSERT INTO manufacturers (slug, name) VALUES ('seller-project', 'Seller project') ON CONFLICT DO NOTHING;

-- The price and stock given with the first submission. After approval the seller's listing holds both.
ALTER TABLE shared_projects
  ADD COLUMN price_paise bigint CHECK (price_paise > 0),
  ADD COLUMN stock integer CHECK (stock > 0),
  ADD COLUMN product_id uuid UNIQUE REFERENCES products(id);

-- Projects shared before this change have no price, so nobody could buy them.
UPDATE shared_projects SET status = 'rejected', review_note = 'Add a price and stock so customers can buy this project.', reviewed_at = now() WHERE status IN ('pending','approved');

-- Keeps the sale in step with the project, even when the private project or the account is deleted.
CREATE FUNCTION shared_project_sale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = 'approved' THEN
    UPDATE products SET status = 'approved', approved_at = coalesce(approved_at, now()) WHERE id = NEW.product_id;
    RETURN NULL;
  END IF;
  UPDATE products SET status = CASE WHEN TG_OP = 'DELETE' THEN 'removed' ELSE 'draft' END WHERE id = OLD.product_id;
  DELETE FROM product_images WHERE product_id = OLD.product_id;
  RETURN NULL;
END $$;
CREATE TRIGGER shared_project_sale AFTER UPDATE OF status OR DELETE ON shared_projects FOR EACH ROW EXECUTE FUNCTION shared_project_sale();

UPDATE content_pages SET body = replace(body, 'and buy all the parts for a project shared by a seller.', 'and buy finished projects made by our sellers.') WHERE slug = 'about';
