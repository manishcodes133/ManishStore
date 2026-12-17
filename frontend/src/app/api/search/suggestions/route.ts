import { getSearchSuggestions } from "@/features/catalog/api";
import { MAX_QUERY_LENGTH } from "@/features/catalog/query";

/** GET /api/search/suggestions?q=lap → products and brands matching by name or brand. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length === 0) return Response.json({ query: "", products: [], brands: [] });
  if (q.length > MAX_QUERY_LENGTH) return Response.json({ detail: "Search term is too long." }, { status: 400 });

  try {
    const suggestions = await getSearchSuggestions(q, 6);
    return Response.json(suggestions, { headers: { "Cache-Control": "public, max-age=30" } });
  } catch {
    return Response.json({ detail: "Suggestions are temporarily unavailable." }, { status: 502 });
  }
}
