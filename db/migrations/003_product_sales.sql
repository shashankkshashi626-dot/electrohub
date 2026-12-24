-- Units in live orders per product, kept by the order service. It holds no customer, seller or price
-- information, so the storefront can rank best sellers without reading private order tables.
CREATE TABLE product_sales (
  product_id uuid PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  units bigint NOT NULL CHECK (units >= 0)
);
