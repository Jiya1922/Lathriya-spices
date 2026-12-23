"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal } from "lucide-react";
import type { Category, Product } from "@/types/store";
import { ProductCard } from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";

function ShopContent() {
  const { getProductsData } = useStore();
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "all";

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"featured" | "price_asc" | "price_desc">("featured");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    getProductsData()
      .then((data) => {
        setProducts(data.products || []);
        setCategories(data.categories || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [getProductsData]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = products.filter((p) => {
      const catMatch =
        selectedCategory === "all" || p.category?.slug === selectedCategory;
      const qMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catMatch && qMatch;
    });

    if (sortBy === "price_asc") {
      return [...list].sort((a, b) => a.starting_price - b.starting_price);
    }
    if (sortBy === "price_desc") {
      return [...list].sort((a, b) => b.starting_price - a.starting_price);
    }
    return list;
  }, [products, selectedCategory, query, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <span className="text-xs font-bold uppercase tracking-widest text-gold">
          Direct from Kerala Estates
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-ink mt-1">
          Our Spice Collection
        </h1>
        <p className="text-sm sm:text-base text-stone-600 mt-3">
          Pure, aromatic spices packed in small batches to preserve natural
          essential oils.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-3xl border border-stone-200/80 p-4 mb-8 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition ${
              selectedCategory === "all"
                ? "bg-forest text-white"
                : "bg-ivory text-stone-700 hover:bg-sand"
            }`}
          >
            All Spices
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition ${
                selectedCategory === cat.slug
                  ? "bg-forest text-white"
                  : "bg-ivory text-stone-700 hover:bg-sand"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by name..."
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-ivory border border-stone-200 text-sm outline-none focus:border-forest"
            />
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-ivory border border-stone-200">
            <SlidersHorizontal className="w-4 h-4 text-stone-500" />
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "featured" | "price_asc" | "price_desc")
              }
              className="text-xs font-semibold bg-transparent outline-none"
            >
              <option value="featured">Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-96 rounded-3xl bg-white border border-stone-200 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-stone-200">
          <p className="font-display text-2xl font-bold text-ink">
            No spices match your filter
          </p>
          <p className="text-sm text-stone-500 mt-2">
            Try clearing your search or selecting All Spices.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-stone-500">
          Loading spices...
        </div>
      }
    >
      <ShopContent />
    </Suspense>
  );
}
