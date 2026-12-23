"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { Category, Product } from "@/types/store";
import { ProductCard } from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";

export default function HomePage() {
  const { site, getHomeData } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHomeData()
      .then((data) => {
        setProducts(data.products || []);
        setCategories(data.categories || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [getHomeData]);

  return (
    <div>
      {/* WELCOME / HERO SECTION — Full-bleed Cardamom Gradient Background */}
      <section
        className="relative min-h-[82vh] lg:min-h-[88vh] flex items-center text-white overflow-hidden"
        style={{
          backgroundImage:
            "linear-gradient(90deg, rgba(5, 22, 9, 0.96) 0%, rgba(5, 22, 9, 0.88) 45%, rgba(5, 22, 9, 0.30) 76%, rgba(5, 22, 9, 0.08) 100%), url('/static/images/home/home_logo.webp')",
          backgroundPosition: "center right",
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 w-full">
          <div className="max-w-2xl space-y-6">
            <span className="inline-block text-[#D4A017] text-xs sm:text-sm font-bold uppercase tracking-[0.22em]">
              PREMIUM SPICES
            </span>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-[52px] font-bold leading-[1.16] tracking-tight text-white">
              Experience the Rich Aroma of{" "}
              <span className="text-[#D4A017]">Authentic Spices</span>
            </h1>

            <p className="text-sm sm:text-lg text-stone-200 leading-relaxed max-w-xl">
              At <strong className="text-white">Lathriya Spices</strong>, we
              deliver handpicked cardamom, black pepper, cloves, cinnamon,
              nutmeg and many more premium spices directly from our farms to
              your kitchen.
            </p>

            <div className="space-y-2.5 pt-1">
              {["Farm Fresh", "Premium Quality", "Naturally Processed"].map(
                (feat) => (
                  <div
                    key={feat}
                    className="flex items-center gap-3 text-sm sm:text-base font-medium text-stone-100"
                  >
                    <CheckCircle2 className="w-5 h-5 text-[#D4A017] shrink-0" />
                    <span>{feat}</span>
                  </div>
                )
              )}
            </div>

            <div className="flex flex-wrap gap-4 pt-3">
              <Link
                href="/shop"
                className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#1B5E20] hover:bg-[#144519] text-white font-bold text-sm sm:text-base shadow-lg transition"
              >
                Shop Now
              </Link>
              <Link
                href="/shop"
                className="inline-flex items-center justify-center px-8 py-3.5 rounded-full border border-white/70 hover:bg-white hover:text-forest text-white font-semibold text-sm sm:text-base transition"
              >
                View Products
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* OUR PRODUCTS SECTION */}
      <section className="py-16 sm:py-20 bg-[#f8f8f8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink">
              Our Products
            </h2>
            <p className="text-sm sm:text-base text-stone-600 mt-3">
              Discover our carefully selected premium spices, sourced directly
              from trusted farms.
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-[440px] rounded-3xl bg-white border border-stone-200 animate-pulse"
                />
              ))}
            </div>
          ) : products.length > 0 ? (
            <div
              className={`grid gap-6 mx-auto ${
                products.length === 1
                  ? "grid-cols-1 max-w-sm"
                  : products.length === 2
                  ? "grid-cols-1 sm:grid-cols-2 max-w-3xl"
                  : products.length === 3
                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl"
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
              }`}
            >
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          ) : (
            <p className="text-center text-stone-500 py-12">
              Catalog is being updated. Check back soon.
            </p>
          )}

          <div className="text-center mt-12">
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-[#1B5E20] hover:bg-[#144519] text-white font-bold text-sm sm:text-base shadow-md transition"
            >
              Explore All Products <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* CATEGORIES FROM DB */}
      {categories.length > 0 && (
        <section className="py-16 bg-ivory border-t border-stone-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-xl mx-auto mb-12">
              <span className="text-xs font-bold uppercase tracking-widest text-gold">
                Browse by Origin
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">
                Explore Spice Categories
              </h2>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                  className="group bg-white rounded-3xl p-5 border border-stone-200/80 hover:border-forest hover:shadow-lg transition text-center"
                >
                  <div className="aspect-square rounded-2xl bg-ivory overflow-hidden mb-4 p-3 flex items-center justify-center">
                    <img
                      src={cat.image_url || "/static/images/main_logo.png"}
                      alt={cat.name}
                      className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <h3 className="font-display text-lg font-bold text-ink group-hover:text-forest">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-stone-500 mt-1 line-clamp-2">
                    {cat.description || `${cat.product_count} varieties`}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FSSAI CERTIFIED & REGISTERED TRUST BANNER */}
      <section className="py-12 bg-white border-t border-stone-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            className="p-6 sm:p-10 rounded-3xl border border-stone-200 shadow-sm"
            style={{
              background: "linear-gradient(135deg, #f9fbf9 0%, #edf7ed 100%)",
            }}
          >
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-ink mb-2">
                  FSSAI Registered Food Safety Guaranteed
                </h3>
                <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                  Every spice batch at <strong>Lathriya Spices</strong> is
                  processed, quality-tested, and packaged in strict compliance
                  with Food Safety Standards Authority of India (FSSAI)
                  guidelines to ensure 100% unadulterated freshness directly
                  from Idukki plantations.
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 border-l-4 border-l-[#1B5E20] shadow-sm px-5 py-4 flex items-center gap-4 shrink-0">
                <img
                  src="/static/images/home/fssai_logo.webp"
                  alt="FSSAI Official Logo"
                  className="h-12 w-auto object-contain shrink-0"
                />
                <div>
                  <div className="font-bold text-sm text-ink">
                    FSSAI Registration License
                  </div>
                  <div className="text-[#1B5E20] font-extrabold text-base sm:text-lg tracking-wide">
                    Lic. No: {site?.fssai_license || "Registered"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
