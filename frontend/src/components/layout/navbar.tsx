"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Heart, Menu, Search, ShoppingBag, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { AccountMenu } from "@/features/auth/account-menu";
import { CartDrawer } from "@/features/cart/components/cart-drawer";
import { CART_OPEN_EVENT, useCartCount } from "@/features/cart/store";
import { SearchCombobox } from "@/features/search/search-combobox";
import { useWishlistCount } from "@/features/wishlist/store";
import { cn } from "@/lib/cn";
import { primaryNav } from "@/lib/site";
import { useDismissable } from "@/lib/use-dismissable";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-[18px] items-center justify-center rounded-pill bg-signal px-1 text-[10px] leading-[18px] font-semibold text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
      role="search"
      className="absolute inset-x-0 top-full border-b border-line bg-surface shadow-card"
    >
      <SearchCombobox onClose={onClose} />
    </motion.div>
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // New key per opening: a panel reopened mid-exit-animation must not revive the old one's state.
  const [searchSession, setSearchSession] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const cartCount = useCartCount();
  const wishlistCount = useWishlistCount();

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  useDismissable(menuOpen, closeMenu);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lets any component open the cart drawer (e.g. "Buy now" on the product page).
  useEffect(() => {
    const open = () => setCartOpen(true);
    window.addEventListener(CART_OPEN_EVENT, open);
    return () => window.removeEventListener(CART_OPEN_EVENT, open);
  }, []);

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-300",
          scrolled || searchOpen ? "border-line bg-surface/85 shadow-[0_1px_0_rgb(0_0_0/0.02)] backdrop-blur-xl" : "border-transparent bg-canvas",
        )}
      >
        <div className="container-page flex h-16 items-center gap-4 lg:h-[72px]">
          <IconButton label="Open menu" className="-ml-2 lg:hidden" onClick={() => setMenuOpen(true)} aria-expanded={menuOpen} aria-controls="mobile-menu">
            <Menu className="size-5" aria-hidden />
          </IconButton>

          <Logo />

          <nav aria-label="Primary" className="mx-auto hidden lg:block">
            <ul className="flex items-center gap-1">
              {primaryNav.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="rounded-pill px-3.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-sunken hover:text-ink">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <IconButton label="Search" onClick={() => {
                if (!searchOpen) setSearchSession((n) => n + 1);
                setSearchOpen(!searchOpen);
              }} aria-expanded={searchOpen}>
              <Search className="size-5" aria-hidden />
            </IconButton>
            <Link href="/wishlist" aria-label={`Wishlist, ${wishlistCount} items`} className="relative inline-flex size-10 items-center justify-center rounded-pill transition-colors hover:bg-sunken">
              <Heart className="size-5" aria-hidden />
              <CountBadge count={wishlistCount} />
            </Link>
            <ThemeToggle />
            <AccountMenu />
            <IconButton label={`Cart, ${cartCount} items`} className="relative" onClick={() => setCartOpen(true)}>
              <ShoppingBag className="size-5" aria-hidden />
              <CountBadge count={cartCount} />
            </IconButton>
          </div>
        </div>

        <AnimatePresence>{searchOpen && <SearchPanel key={searchSession} onClose={closeSearch} />}</AnimatePresence>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" id="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu">
            <motion.div className="absolute inset-0 bg-scrim" onClick={closeMenu} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.nav
              aria-label="Mobile"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              className="absolute inset-y-0 left-0 flex w-[min(86vw,360px)] flex-col bg-surface p-5"
            >
              <div className="mb-8 flex items-center justify-between">
                <Logo />
                <IconButton label="Close menu" onClick={closeMenu}>
                  <X className="size-5" aria-hidden />
                </IconButton>
              </div>
              <ul className="flex flex-col">
                {primaryNav.map((item) => (
                  <li key={item.href} className="border-b border-line">
                    <Link href={item.href} onClick={closeMenu} className="block py-4 font-display text-xl font-semibold tracking-tight">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>

      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  );
}
