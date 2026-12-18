"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, ImagePlus, Plus, Trash2, Upload } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Button, IconButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { FormAlert, TextField, inputClasses } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { isApiError } from "@/lib/api/errors";
import { adminApi, type AdminImage, type AdminProduct, type ProductInput } from "./api";
import { Panel, SelectLabelled, Switch, TextAreaField } from "./ui";
import { useAdminQuery } from "./use-admin-query";

const MAX_IMAGES = 8;
const MAX_SPECS = 30;
const MAX_HIGHLIGHTS = 8;
const MAX_UPLOAD_MB = 5;
const MANUAL_IMAGE_SIZE = { width: 940, height: 788 }; // the shape of the catalogue's own artwork

interface FormState {
  name: string;
  slug: string;
  sku: string;
  brand: string;
  category: string;
  price: string;
  compareAtPrice: string;
  quantity: string;
  description: string;
  highlights: string;
  specs: { id: number; label: string; value: string }[];
  images: AdminImage[];
  isActive: boolean;
  isFeatured: boolean;
}

type Errors = Partial<Record<keyof FormState | "form", string>>;

let specId = 0;
const newSpec = (label = "", value = "") => ({ id: ++specId, label, value });

function toState(p?: AdminProduct): FormState {
  return {
    name: p?.name ?? "",
    slug: p?.slug ?? "",
    sku: p?.sku ?? "",
    brand: p?.brand ?? "",
    category: p?.category.slug ?? "",
    price: p ? String(p.price) : "",
    compareAtPrice: p?.compareAtPrice != null ? String(p.compareAtPrice) : "",
    quantity: p ? String(p.quantity) : "0",
    description: p?.description ?? "",
    highlights: (p?.highlights ?? []).join("\n"),
    specs: (p?.specifications ?? []).map((s) => newSpec(s.label, s.value)),
    images: p?.images ?? [],
    isActive: p?.isActive ?? true,
    isFeatured: p?.isFeatured ?? false,
  };
}

const isMoney = (v: string) => /^\d{1,8}(\.\d{1,2})?$/.test(v.trim());

/** Checks the form like the API will, so most mistakes are caught before a request is sent. */
function validate(s: FormState): { errors: Errors; input?: ProductInput } {
  const errors: Errors = {};
  if (!s.name.trim()) errors.name = "Enter a product name.";
  if (!s.sku.trim()) errors.sku = "Enter a SKU.";
  else if (!/^[A-Za-z0-9-]+$/.test(s.sku.trim())) errors.sku = "Use letters, digits and hyphens only.";
  if (s.slug.trim() && !/^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/.test(s.slug.trim())) errors.slug = "Use letters, digits and single hyphens, like my-product.";
  if (!s.brand.trim()) errors.brand = "Enter a brand.";
  if (!s.category) errors.category = "Choose a category.";
  if (!isMoney(s.price)) errors.price = "Enter a price in rupees, such as 1999 or 1999.50.";
  if (s.compareAtPrice.trim()) {
    if (!isMoney(s.compareAtPrice)) errors.compareAtPrice = "Enter a price in rupees, or leave it empty.";
    else if (!errors.price && Number(s.compareAtPrice) <= Number(s.price)) errors.compareAtPrice = "It must be higher than the price, or empty.";
  }
  if (!/^\d{1,7}$/.test(s.quantity.trim())) errors.quantity = "Enter a whole number of units, 0 or more.";
  if (!s.description.trim()) errors.description = "Write a short description.";
  const highlights = s.highlights.split("\n").map((l) => l.trim()).filter(Boolean);
  if (highlights.length > MAX_HIGHLIGHTS) errors.highlights = `Use at most ${MAX_HIGHLIGHTS} highlights.`;
  if (highlights.some((h) => h.length > 120)) errors.highlights = "Keep each highlight under 120 characters.";
  const specs = s.specs.filter((x) => x.label.trim() || x.value.trim());
  if (specs.some((x) => !x.label.trim() || !x.value.trim())) errors.specs = "Fill in both the label and the value, or remove the row.";
  if (Object.keys(errors).length) return { errors };

  return {
    errors,
    input: {
      name: s.name.trim(),
      slug: s.slug.trim() || undefined,
      sku: s.sku.trim(),
      brand: s.brand.trim(),
      category: s.category,
      price: Number(s.price),
      compareAtPrice: s.compareAtPrice.trim() ? Number(s.compareAtPrice) : null,
      quantity: Number(s.quantity),
      description: s.description.trim(),
      highlights,
      specifications: specs.map((x) => ({ label: x.label.trim(), value: x.value.trim() })),
      images: s.images.map((i) => ({ ...i, alt: i.alt.trim() || s.name.trim() })),
      isActive: s.isActive,
      isFeatured: s.isFeatured,
    },
  };
}

/** Maps the API's business-rule errors onto the field they belong to. */
const CODE_FIELDS: Record<string, keyof FormState> = {
  slug_taken: "slug",
  slug_invalid: "slug",
  sku_taken: "sku",
  category_invalid: "category",
  compare_at_invalid: "compareAtPrice",
  stock_below_reserved: "quantity",
  image_url_invalid: "images",
};

export function ProductForm({ productId }: { productId?: number }) {
  const categories = useAdminQuery(() => adminApi.categories(), "categories");
  const brands = useAdminQuery(() => adminApi.brands(), "brands");
  const product = useAdminQuery(() => (productId ? adminApi.product(productId) : Promise.resolve(undefined)), `product-${productId ?? "new"}`);

  const back = (
    <Link href="/admin/products" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
      <ArrowLeft className="size-4" aria-hidden /> All products
    </Link>
  );

  if (productId && product.error && !product.data) {
    return (
      <>
        {back}
        <ErrorState title="This product couldn't load" message={product.error} onRetry={product.reload} />
      </>
    );
  }
  if ((productId && !product.data) || !categories.data) {
    if (categories.error) return <ErrorState title="The form couldn't load" message={categories.error} onRetry={categories.reload} />;
    return (
      <>
        {back}
        <div aria-busy="true" aria-label="Loading product" className="space-y-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-64 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      </>
    );
  }

  return (
    <>
      {back}
      {/* Keyed by the saved timestamp, so a successful save re-seeds the form from the server's copy. */}
      <FormBody
        key={product.data?.updatedAt ?? "new"}
        product={product.data}
        categories={categories.data}
        brandNames={brands.data?.map((b) => b.name) ?? []}
        onSaved={(saved) => product.setData(() => saved)}
      />
    </>
  );
}

function FormBody({
  product,
  categories,
  brandNames,
  onSaved,
}: {
  product?: AdminProduct;
  categories: { slug: string; name: string; isActive: boolean }[];
  brandNames: string[];
  onSaved: (product: AdminProduct) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState(() => toState(product));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const brandListId = useId();
  const editing = Boolean(product);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setState((s) => ({ ...s, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { errors: found, input } = validate(state);
    if (!input) {
      setErrors({ ...found, form: "Some fields need attention. They are marked below." });
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const saved = product ? await adminApi.updateProduct(product.id, input) : await adminApi.createProduct(input);
      toast({ tone: "success", title: product ? "Product saved" : "Product created", description: saved.name });
      if (product) onSaved(saved);
      else router.push(`/admin/products/${saved.id}`);
    } catch (error) {
      if (!isApiError(error)) {
        setErrors({ form: "Something went wrong. Please try again." });
      } else {
        const field = CODE_FIELDS[error.code];
        setErrors({ ...(error.fields as Errors), ...(field ? { [field]: error.message } : { form: Object.keys(error.fields).length ? "Please fix the marked fields." : error.message }) });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{product ? product.name : "New product"}</h1>
          {product && (
            <p className="mt-1.5 text-sm text-muted">
              {product.sku} · {product.available} available
              {product.reserved > 0 ? ` (${product.reserved} held by unpaid orders)` : ""}
            </p>
          )}
        </div>
        {product?.isActive && (
          <Link href={`/products/${product.slug}`} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
            View in store <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        )}
      </header>

      {errors.form && <div className="mb-6"><FormAlert>{errors.form}</FormAlert></div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Panel title="Basics">
            <div className="grid gap-5 p-5 sm:grid-cols-2">
              <TextField className="sm:col-span-2" label="Name" value={state.name} error={errors.name} maxLength={200} onChange={(e) => set("name", e.target.value)} />
              <TextField label="SKU" value={state.sku} error={errors.sku} maxLength={32} hint="Letters, digits and hyphens. Must be unique." onChange={(e) => set("sku", e.target.value)} />
              <div>
                <TextField label="Brand" list={brandListId} value={state.brand} error={errors.brand} maxLength={100} hint="Pick one or type a new brand." onChange={(e) => set("brand", e.target.value)} />
                <datalist id={brandListId}>
                  {brandNames.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>
              <SelectLabelled label="Category" value={state.category} error={errors.category} onChange={(e) => set("category", e.target.value)}>
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                    {c.isActive ? "" : " (hidden)"}
                  </option>
                ))}
              </SelectLabelled>
              <TextField
                label="URL slug"
                aside="Optional"
                value={state.slug}
                error={errors.slug}
                maxLength={120}
                hint={editing ? "Changing it breaks links that customers have saved." : "Leave empty to create it from the name."}
                onChange={(e) => set("slug", e.target.value)}
              />
            </div>
          </Panel>

          <Panel title="Pricing and stock">
            <div className="grid gap-5 p-5 sm:grid-cols-3">
              <TextField label="Price (₹)" inputMode="decimal" value={state.price} error={errors.price} onChange={(e) => set("price", e.target.value)} />
              <TextField
                label="Compare-at price (₹)"
                aside="Optional"
                inputMode="decimal"
                value={state.compareAtPrice}
                error={errors.compareAtPrice}
                hint="The old price. Shown struck through, with the discount."
                onChange={(e) => set("compareAtPrice", e.target.value)}
              />
              <TextField
                label="Units on hand"
                inputMode="numeric"
                value={state.quantity}
                error={errors.quantity}
                hint={product && product.reserved > 0 ? `${product.reserved} are held by unpaid orders.` : undefined}
                onChange={(e) => set("quantity", e.target.value)}
              />
            </div>
          </Panel>

          <Panel title="Description">
            <div className="space-y-5 p-5">
              <TextAreaField label="Description" value={state.description} error={errors.description} maxLength={5000} onChange={(e) => set("description", e.target.value)} />
              <TextAreaField
                label="Highlights"
                value={state.highlights}
                error={errors.highlights}
                className="[&_textarea]:min-h-24"
                hint={`One per line, up to ${MAX_HIGHLIGHTS}. Shown as ticks next to the price.`}
                onChange={(e) => set("highlights", e.target.value)}
              />
            </div>
          </Panel>

          <Panel
            title="Specifications"
            action={
              <Button variant="secondary" size="sm" disabled={state.specs.length >= MAX_SPECS} onClick={() => set("specs", [...state.specs, newSpec()])}>
                <Plus className="size-4" aria-hidden /> Add row
              </Button>
            }
          >
            <div className="space-y-3 p-5">
              {state.specs.length === 0 && <p className="text-sm text-muted">No specifications yet. Add rows such as “Battery — 5,000mAh”.</p>}
              {state.specs.map((spec, i) => (
                <div key={spec.id} className="flex items-start gap-2">
                  <input aria-label={`Specification ${i + 1} label`} placeholder="Label" value={spec.label} maxLength={100} className={inputClasses} onChange={(e) => set("specs", state.specs.map((x) => (x.id === spec.id ? { ...x, label: e.target.value } : x)))} />
                  <input aria-label={`Specification ${i + 1} value`} placeholder="Value" value={spec.value} maxLength={255} className={inputClasses} onChange={(e) => set("specs", state.specs.map((x) => (x.id === spec.id ? { ...x, value: e.target.value } : x)))} />
                  <IconButton label={`Remove specification ${i + 1}`} className="mt-0.5 shrink-0" onClick={() => set("specs", state.specs.filter((x) => x.id !== spec.id))}>
                    <Trash2 className="size-4" aria-hidden />
                  </IconButton>
                </div>
              ))}
              {errors.specs && <p className="text-xs font-medium text-danger">{errors.specs}</p>}
            </div>
          </Panel>

          <ImagesPanel images={state.images} error={errors.images} productName={state.name} onChange={(images) => set("images", images)} />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <Panel title="Visibility">
            <div className="space-y-5 p-5">
              <label className="flex items-start justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium">Visible in store</span>
                  <span className="mt-0.5 block text-xs text-muted">Turn off to archive. Archived products keep their order history but can&apos;t be bought.</span>
                </span>
                <Switch label="Visible in store" checked={state.isActive} onChange={(v) => set("isActive", v)} />
              </label>
              <label className="flex items-start justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium">Featured</span>
                  <span className="mt-0.5 block text-xs text-muted">Shown first in Recommended order and on the home page.</span>
                </span>
                <Switch label="Featured" checked={state.isFeatured} onChange={(v) => set("isFeatured", v)} />
              </label>
            </div>
          </Panel>
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" disabled={saving} aria-busy={saving}>
              {saving ? "Saving…" : product ? "Save changes" : "Create product"}
            </Button>
            <Button variant="ghost" onClick={() => router.push("/admin/products")} disabled={saving}>
              Cancel
            </Button>
          </div>
        </aside>
      </div>
    </form>
  );
}

function ImagesPanel({ images, error, productName, onChange }: { images: AdminImage[]; error?: string; productName: string; onChange: (images: AdminImage[]) => void }) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [path, setPath] = useState("");
  const [pathError, setPathError] = useState<string | null>(null);

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow choosing the same file again
    if (!files.length) return;
    const room = MAX_IMAGES - images.length;
    if (files.length > room) toast({ tone: "info", title: `Only ${room} more ${room === 1 ? "image fits" : "images fit"}`, description: `A product can have up to ${MAX_IMAGES} images.` });
    setUploading(true);
    let next = images;
    for (const file of files.slice(0, Math.max(0, room))) {
      if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
        toast({ tone: "error", title: `${file.name} is too large`, description: `Images can be at most ${MAX_UPLOAD_MB} MB.` });
        continue;
      }
      try {
        const up = await adminApi.upload(file);
        next = [...next, { url: up.url, alt: productName.trim() || file.name.replace(/\.[^.]+$/, ""), width: up.width, height: up.height }];
        onChange(next);
      } catch (error) {
        toast({ tone: "error", title: `Couldn't upload ${file.name}`, description: isApiError(error) ? error.message : "Please try again." });
      }
    }
    setUploading(false);
  }

  function addPath() {
    const value = path.trim();
    if (!/^\/(?!\/)[^\s]+$/.test(value)) return setPathError("Enter a path on this site that starts with a single slash, like /images/products/lapi.png.");
    onChange([...images, { url: value, alt: productName.trim() || "Product image", ...MANUAL_IMAGE_SIZE }]);
    setPath("");
    setPathError(null);
  }

  const move = (from: number, to: number) => {
    const next = [...images];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  };

  return (
    <Panel
      title="Images"
      action={
        <>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={onFiles} />
          <Button variant="secondary" size="sm" disabled={uploading || images.length >= MAX_IMAGES} onClick={() => fileInput.current?.click()} aria-busy={uploading}>
            <Upload className="size-4" aria-hidden /> {uploading ? "Uploading…" : "Upload"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 p-5">
        {images.length === 0 && (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
            <ImagePlus className="mb-2 size-5" aria-hidden />
            Upload JPEG, PNG, WebP or GIF images up to {MAX_UPLOAD_MB} MB. The first image is the main one.
          </div>
        )}
        <ul className="space-y-3">
          {images.map((img, i) => (
            <li key={`${img.url}-${i}`} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
              <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-canvas">
                <Image src={img.url} alt="" fill sizes="64px" unoptimized className="object-contain p-1" />
              </span>
              <div className="min-w-0 flex-1">
                <input
                  aria-label={`Description of image ${i + 1}`}
                  value={img.alt}
                  maxLength={200}
                  placeholder="Describe the image for screen readers"
                  className={inputClasses}
                  onChange={(e) => onChange(images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
                />
                <p className="mt-1 truncate text-xs text-subtle">{i === 0 ? "Main image · " : ""}{img.url}</p>
              </div>
              <div className="flex shrink-0 flex-col sm:flex-row">
                <IconButton label={`Move image ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <ArrowUp className="size-4" aria-hidden />
                </IconButton>
                <IconButton label={`Move image ${i + 1} later`} disabled={i === images.length - 1} onClick={() => move(i, i + 1)}>
                  <ArrowDown className="size-4" aria-hidden />
                </IconButton>
                <IconButton label={`Remove image ${i + 1}`} onClick={() => onChange(images.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
        {error && <p className="text-xs font-medium text-danger">{error}</p>}
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <input
              aria-label="Add an image from this site by path"
              aria-invalid={pathError ? true : undefined}
              value={path}
              placeholder="Or a path on this site: /images/products/lapi.png"
              className={inputClasses}
              onChange={(e) => setPath(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addPath();
                }
              }}
            />
            {pathError && <p className="mt-1.5 text-xs font-medium text-danger">{pathError}</p>}
          </div>
          <Button variant="secondary" disabled={images.length >= MAX_IMAGES || !path.trim()} onClick={addPath}>
            Add
          </Button>
        </div>
      </div>
    </Panel>
  );
}
