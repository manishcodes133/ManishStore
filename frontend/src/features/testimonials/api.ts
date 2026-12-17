import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { serverApi } from "@/lib/api/server";
import { serverConfig } from "@/lib/config";

export interface Testimonial {
  id: number;
  quote: string;
  author: string;
  /** Null from the API: customer locations are not published. */
  location: string | null;
  productName: string | null;
  /** True for development placeholder copy; never true for data from the API. */
  isSample: boolean;
}

/**
 * Placeholder copy for development only, labelled "sample" in the UI.
 * In API mode the section shows approved 4–5 star reviews from the backend, or hides when there are none.
 */
const sampleTestimonials: Testimonial[] = [
  { id: 1, quote: "Clear product details and the order arrived exactly when promised. Easy decision to come back.", author: "Sample customer", location: "Pune", productName: "14-inch Laptop, Core i5", isSample: true },
  { id: 2, quote: "Checkout took under a minute and I could track every step of the delivery.", author: "Sample customer", location: "Jaipur", productName: "Wireless Over-Ear Headphones", isSample: true },
  { id: 3, quote: "Support answered my question about the smartwatch the same day. Very straightforward store.", author: "Sample customer", location: "Kochi", productName: "Smartwatch, 1.3-inch AMOLED", isSample: true },
];

export async function getTestimonials(): Promise<Testimonial[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("reviews");
  if (serverConfig.dataSource !== "api") return sampleTestimonials;
  return serverApi<Testimonial[]>("/reviews/featured");
}
