import { getProductsBySlugs } from "@/features/catalog/api";

const SLUG = /^[a-z0-9-]{1,120}$/;

/** GET /api/products?slug=a&slug=b → current product data for the given slugs (max 24). */
export async function GET(request: Request) {
  const slugs = [...new Set(new URL(request.url).searchParams.getAll("slug"))].filter((s) => SLUG.test(s)).slice(0, 24);
  if (slugs.length === 0) return Response.json({ items: [] });

  try {
    return Response.json({ items: await getProductsBySlugs(slugs) }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch {
    return Response.json({ detail: "Products are temporarily unavailable." }, { status: 502 });
  }
}
