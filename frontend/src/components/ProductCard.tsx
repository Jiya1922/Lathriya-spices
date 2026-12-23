"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, ShoppingBag, Zap, Eye, Plus, Minus } from "lucide-react";
import type { Product } from "@/types/store";
import { useStore } from "@/context/StoreContext";

function getStockMeta(stock: number) {
  if (stock <= 0) {
    return { dotClass: "bg-red-600", label: "Out of Stock" };
  }
  if (stock <= 8) {
    return { dotClass: "bg-amber-600", label: `${stock} Left` };
  }
  return { dotClass: "bg-emerald-700", label: "In Stock" };
}

export function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const { addToCart } = useStore();
  const defaultVariant =
    product.variants.find((v) => v.is_default) || product.variants[0] || null;

  const [selectedId, setSelectedId] = useState<number | null>(
    defaultVariant ? defaultVariant.id : null
  );
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);

  const activeVariant =
    product.variants.find((v) => v.id === selectedId) || defaultVariant;
  const stock = activeVariant ? activeVariant.stock_quantity : 0;
  const stockMeta = getStockMeta(stock);

  async function handleAdd(buyNow: boolean) {
    if (!activeVariant || busy) return;
    setBusy(true);
    const res = await addToCart(activeVariant.id, qty, buyNow);
    setBusy(false);
    if (res.ok && buyNow) {
      router.push("/checkout");
    }
  }

  return (
    <div className="group bg-white rounded-3xl border border-stone-200/90 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 ease-out overflow-hidden flex flex-col">
      {/* Top Controls: Weight Select + Quantity */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 border-b border-stone-100 bg-stone-50/50">
        {product.variants.length > 0 ? (
          <select
            value={activeVariant?.id ?? ""}
            onChange={(e) => {
              setSelectedId(Number(e.target.value));
              setQty(1);
            }}
            aria-label={`Select weight for ${product.name}`}
            className="text-xs font-semibold text-ink bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-forest max-w-[155px] truncate transition-colors"
          >
            {product.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.weight} — ₹{v.price.toFixed(0)}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs font-semibold text-stone-500">Standard</span>
        )}

        <div className="inline-flex items-center border border-stone-200 rounded-lg bg-white px-1 py-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="p-1 text-stone-600 hover:text-forest transition-colors"
            aria-label="Decrease quantity"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="px-2 text-xs font-bold min-w-[20px] text-center">
            {qty}
          </span>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))}
            className="p-1 text-stone-600 hover:text-forest transition-colors"
            aria-label="Increase quantity"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Framed Product Image with Rounded Corners & Seamless Blend */}
      <div className="px-4 pt-4">
        <Link
          href={`/product/${encodeURIComponent(product.slug)}`}
          className="block relative aspect-[4/3] rounded-2xl bg-stone-100/80 border border-stone-200/60 overflow-hidden"
        >
          <img
            src={product.image_url || "/static/images/main_logo.png"}
            alt={product.name}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-contain p-3 mix-blend-multiply group-hover:scale-105 transition-transform duration-500 ease-out"
          />
        </Link>
      </div>

      {/* Body */}
      <div className="p-5 pt-4 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase text-stone-500">
            <span className={`w-1.5 h-1.5 rounded-full ${stockMeta.dotClass}`} />
            {stockMeta.label}
          </span>

          {product.review_count > 0 && (
            <div className="inline-flex items-center gap-1 text-xs font-bold text-stone-700">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              {product.avg_rating}
            </div>
          )}
        </div>

        <Link
          href={`/product/${encodeURIComponent(product.slug)}`}
          className="font-display text-lg font-bold text-ink hover:text-forest transition-colors line-clamp-1"
        >
          {product.name}
        </Link>

        <p className="text-xs text-stone-600 mt-1.5 line-clamp-2 flex-1 leading-relaxed">
          {product.description}
        </p>

        <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-stone-400 block">Price</span>
            <span className="text-xl font-extrabold text-forest">
              ₹{(activeVariant ? activeVariant.price : product.starting_price).toFixed(2)}
            </span>
          </div>
          <Link
            href={`/product/${encodeURIComponent(product.slug)}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-forest transition-colors"
          >
            <Eye className="w-3.5 h-3.5" /> View Details
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy || stock <= 0}
            onClick={() => handleAdd(false)}
            className="py-2.5 px-3 rounded-xl border border-forest text-forest hover:bg-forest hover:text-white disabled:opacity-40 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all duration-200"
          >
            <ShoppingBag className="w-3.5 h-3.5" /> Add to Cart
          </button>
          <button
            type="button"
            disabled={busy || stock <= 0}
            onClick={() => handleAdd(true)}
            className="py-2.5 px-3 rounded-xl bg-[#D4A017] hover:bg-gold text-white disabled:opacity-40 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all duration-200"
          >
            <Zap className="w-3.5 h-3.5" /> Buy Now
          </button>
        </div>
      </div>
    </div>
  );
}
