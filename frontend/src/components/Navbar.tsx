"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Search,
  ShoppingBag,
  User,
  LogOut,
  Menu,
  X,
  ChevronRight,
  LayoutDashboard,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { redirectToGoogleLogin } from "@/lib/api";

interface SearchHit {
  name: string;
  slug: string;
  price: string;
  img: string;
}

export function Navbar() {
  const pathname = usePathname();
  const { user, authenticated, cartCount, logout } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/products/search/?q=${encodeURIComponent(q)}`,
          { credentials: "include" }
        );
        const data = await res.json();
        setResults(data?.products || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/shop", label: "Shop Spices" },
    { href: "/about", label: "Our Heritage" },
    { href: "/contact", label: "Contact" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-ivory/95 backdrop-blur-md">
      <div className="bg-forest text-ivory/90 text-xs py-1.5 px-4 text-center tracking-wide">
        <span className="font-medium">
          Single-Origin Idukki Estate Spices &bull; Free Delivery Across India &bull; FSSAI Certified
        </span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 shrink-0">
          <img
            src="/static/images/main_logo.png"
            alt="Lathriya Spices"
            className="h-12 w-12 sm:h-14 sm:w-14 object-contain rounded-xl"
          />
          <div className="leading-none">
            <span className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-forest">
              Lathriya
            </span>{" "}
            <span className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-gold">
              Spices
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-200 ${
                  active
                    ? "bg-forest text-white"
                    : "text-ink/80 hover:text-forest hover:bg-sand/70"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          {authenticated && user?.is_staff && (
            <Link
              href="/dashboard"
              className={`px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition-colors duration-200 ${
                pathname.startsWith("/dashboard")
                  ? "bg-stone-900 text-white"
                  : "text-stone-700 hover:bg-stone-200/70"
              }`}
            >
              <LayoutDashboard className="w-4 h-4" /> Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3" ref={searchRef}>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className="p-2.5 rounded-lg text-ink/80 hover:text-forest hover:bg-sand transition-colors"
              aria-label="Search spices"
            >
              <Search className="w-5 h-5" />
            </button>

            {searchOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-stone-200 p-3 z-50">
                <div className="flex items-center gap-2 border border-stone-200 rounded-xl px-3 py-2 focus-within:border-forest">
                  <Search className="w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search cardamom, black pepper..."
                    autoFocus
                    className="w-full text-sm bg-transparent outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="text-stone-400 hover:text-stone-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-stone-100">
                  {!query.trim() ? (
                    <p className="text-xs text-stone-400 text-center py-4">
                      Type a spice name to search...
                    </p>
                  ) : searching ? (
                    <p className="text-xs text-stone-500 text-center py-4">
                      Searching catalog...
                    </p>
                  ) : results.length === 0 ? (
                    <p className="text-xs text-stone-500 text-center py-4">
                      No matching spices found.
                    </p>
                  ) : (
                    results.map((item) => (
                      <Link
                        key={item.slug}
                        href={`/product/${encodeURIComponent(item.slug)}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-ivory transition-colors"
                      >
                        <img
                          src={item.img || "/static/images/main_logo.png"}
                          alt={item.name}
                          loading="lazy"
                          className="w-10 h-10 object-cover rounded-lg border border-stone-100 bg-white"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-ink truncate">
                            {item.name}
                          </div>
                          <div className="text-xs font-bold text-forest">
                            From ₹{item.price}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400" />
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <Link
            href="/cart"
            className="relative p-2.5 rounded-lg text-ink/80 hover:text-forest hover:bg-sand transition-colors"
            aria-label="View cart"
          >
            <ShoppingBag className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[19px] h-[19px] px-1 rounded-full bg-forest text-white text-[11px] font-bold flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </Link>

          {authenticated && user ? (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-sand hover:bg-stone-200/80 text-forest text-sm font-semibold transition-colors"
              >
                <User className="w-4 h-4" />
                <span className="max-w-[110px] truncate">
                  {user.first_name || user.email.split("@")[0]}
                </span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="p-2 rounded-lg text-stone-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => redirectToGoogleLogin(pathname)}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest hover:bg-forest-light text-white text-sm font-semibold transition-colors"
            >
              <User className="w-4 h-4" />
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-ink/80 hover:bg-sand transition-colors"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-stone-200 bg-ivory px-4 py-4 space-y-1.5">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="block px-4 py-2.5 rounded-lg text-sm font-semibold text-ink hover:bg-sand"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/cart"
            onClick={() => setMobileOpen(false)}
            className="block px-4 py-2.5 rounded-lg text-sm font-semibold text-ink hover:bg-sand"
          >
            Cart ({cartCount})
          </Link>
          {authenticated && user?.is_staff && (
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="block px-4 py-2.5 rounded-lg text-sm font-semibold text-stone-900 bg-stone-200/70"
            >
              Admin Console
            </Link>
          )}
          {authenticated ? (
            <>
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="block px-4 py-2.5 rounded-lg text-sm font-semibold text-forest bg-sand"
              >
                My Profile & Orders
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  logout();
                }}
                className="w-full text-left px-4 py-2.5 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => redirectToGoogleLogin(pathname)}
              className="w-full px-4 py-2.5 rounded-lg text-sm font-semibold bg-forest text-white"
            >
              Sign in with Google
            </button>
          )}
        </div>
      )}
    </header>
  );
}
