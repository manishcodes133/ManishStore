import type { Metadata } from "next";
import { WishlistView } from "@/features/wishlist/wishlist-view";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <div className="container-page py-12 lg:py-16">
      <header className="mb-10">
        <p className="eyebrow mb-3 text-signal-hover">Saved</p>
        <h1 className="font-display text-display-lg font-semibold">Your wishlist</h1>
        <p className="mt-3 text-muted">Saved on this device. Sign-in and account sync come with customer accounts.</p>
      </header>
      <WishlistView />
    </div>
  );
}
