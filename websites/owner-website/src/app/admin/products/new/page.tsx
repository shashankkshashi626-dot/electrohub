import { adminDb } from "@/server/admin-db";
import { formLists } from "@/server/products";
import { adminSaveProduct } from "@/actions/admin";
import { Submit } from "@/components/form";
import { ProductForm } from "@/components/product-form";
import { Crumbs } from "@/components/ui";
export const metadata = { title: "Add a product" };
export default async function Page() { return <><Crumbs items={[["Products", "/admin/products"], ["Add a product"]]} /><h1>Add a product</h1><p className="muted">Products you add here are published at once. Mark a value as verified only when you have read it on the source page.</p><ProductForm admin action={adminSaveProduct} lists={await adminDb(formLists)} submit={<Submit>Publish product</Submit>} /></>; }
