/** Brand-level copy and store policies shown in the UI. Pricing rules live on the backend. */
export const site = {
  name: "ManishStore",
  tagline: "Technology, thoughtfully chosen.",
  description:
    "ManishStore is an online electronics store for laptops, smartphones, audio, wearables and televisions, with secure payments and delivery across India.",
  supportEmail: "support@manishstore.example",
  announcement: "Free delivery on orders over ₹999 · Easy 30-day returns",
  freeDeliveryThreshold: 999,
} as const;

export const primaryNav = [
  { label: "Shop all", href: "/products" },
  { label: "Laptops", href: "/products?category=computers" },
  { label: "Mobiles", href: "/products?category=mobiles" },
  { label: "Audio", href: "/products?category=audio" },
  { label: "Wearables", href: "/products?category=wearables" },
  { label: "TV & Video", href: "/products?category=tv-video" },
] as const;
