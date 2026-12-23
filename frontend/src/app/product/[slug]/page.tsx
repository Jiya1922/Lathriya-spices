"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Star,
  ShoppingBag,
  Zap,
  Plus,
  Minus,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";
import type { Product, ReviewItem } from "@/types/store";
import { useStore } from "@/context/StoreContext";
import { apiFetch, ApiError, redirectToGoogleLogin } from "@/lib/api";

function getProductStockBadge(stock: number) {
  if (stock <= 0) {
    return {
      badgeClass: "bg-red-100 text-red-700",
      label: "Out of Stock",
    };
  }
  if (stock <= 10) {
    return {
      badgeClass: "bg-amber-100 text-amber-800",
      label: `${stock} units in stock`,
    };
  }
  return {
    badgeClass: "bg-emerald-100 text-emerald-800",
    label: `${stock} units in stock`,
  };
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();
  const { authenticated, addToCart, showToast } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [activeImage, setActiveImage] = useState<string>("");
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<"benefits" | "ingredients" | "storage">("benefits");

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/products/${encodeURIComponent(slug)}/`, {
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.product) {
          setProduct(data.product);
          setReviews(data.reviews || []);
          setActiveImage(data.product.image_url);
          const def =
            data.product.variants.find((v: { is_default: boolean }) => v.is_default) ||
            data.product.variants[0];
          if (def) setSelectedVariantId(def.id);
          if (data.user_review) {
            setRating(data.user_review.rating);
            setComment(data.user_review.comment || "");
          }
        }
      })
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16">
        <div className="h-[460px] rounded-3xl bg-white border border-stone-200 animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-ink">
          Product not found
        </h1>
        <Link
          href="/shop"
          className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-forest text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Shop
        </Link>
      </div>
    );
  }

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ||
    product.variants[0] ||
    null;
  const stock = activeVariant ? activeVariant.stock_quantity : 0;
  const stockBadge = getProductStockBadge(stock);

  const gallery = Array.from(
    new Set(
      [product.image_url, product.side_image_url, product.package_image_url].filter(
        Boolean
      )
    )
  );

  async function handleAction(buyNow: boolean) {
    if (!activeVariant || busy) return;
    setBusy(true);
    const res = await addToCart(activeVariant.id, qty, buyNow);
    setBusy(false);
    if (res.ok && buyNow) {
      router.push("/checkout");
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!authenticated) {
      redirectToGoogleLogin(`/product/${product?.slug}`);
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await apiFetch<{ success: boolean; review: ReviewItem }>(
        `/api/products/${encodeURIComponent(product!.slug)}/review/`,
        {
          method: "POST",
          body: JSON.stringify({ rating, comment }),
        }
      );
      setReviews((prev) => [
        res.review,
        ...prev.filter((r) => r.id !== res.review.id),
      ]);
      showToast("Thank you! Your review has been saved.");
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Failed to save review.", true);
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link
        href="/shop"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-forest mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back to All Spices
      </Link>

      <div className="grid lg:grid-cols-12 gap-10 bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-10 shadow-sm">
        {/* Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="aspect-square rounded-3xl bg-ivory border border-stone-200/70 p-8 flex items-center justify-center">
            <img
              src={activeImage || product.image_url}
              alt={product.name}
              className="w-full h-full object-contain"
            />
          </div>
          {gallery.length > 1 && (
            <div className="flex gap-3">
              {gallery.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImage(img)}
                  className={`w-20 h-20 rounded-2xl p-2 bg-ivory border-2 transition ${
                    activeImage === img ? "border-forest" : "border-stone-200"
                  }`}
                >
                  <img
                    src={img}
                    alt=""
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="lg:col-span-6 flex flex-col">
          {product.category && (
            <span className="text-xs font-bold uppercase tracking-widest text-gold">
              {product.category.name}
            </span>
          )}
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">
            {product.name}
          </h1>

          <div className="flex items-center gap-3 mt-3">
            <div className="inline-flex items-center gap-1 text-amber-600 font-bold text-sm">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              {product.avg_rating || "New"}
            </div>
            <span className="text-xs text-stone-500">
              ({product.review_count} reviews)
            </span>
            <span className={`ml-auto px-3 py-1 rounded-full text-xs font-bold ${stockBadge.badgeClass}`}>
              {stockBadge.label}
            </span>
          </div>

          <p className="text-sm sm:text-base text-stone-600 mt-5 leading-relaxed">
            {product.description}
          </p>

          <div className="mt-6">
            <div className="text-3xl font-extrabold text-forest">
              ₹{(activeVariant ? activeVariant.price : product.starting_price).toFixed(2)}
            </div>
            {product.price_notice && (
              <p className="text-xs text-stone-500 mt-1">{product.price_notice}</p>
            )}
          </div>

          {/* Variants */}
          {product.variants.length > 0 && (
            <div className="mt-6">
              <label className="text-xs font-bold uppercase tracking-wider text-stone-500 block mb-2.5">
                Select Pack Size
              </label>
              <div className="flex flex-wrap gap-2.5">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setQty(1);
                    }}
                    className={`px-5 py-2.5 rounded-full text-sm font-bold border transition ${
                      activeVariant?.id === v.id
                        ? "bg-forest text-white border-forest shadow-sm"
                        : "bg-ivory text-ink border-stone-300 hover:border-forest"
                    }`}
                  >
                    {v.weight} &bull; ₹{v.price.toFixed(0)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center border border-stone-300 rounded-full bg-ivory px-2 py-1">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="p-2 text-stone-600 hover:text-forest"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 font-bold text-sm">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))}
                className="p-2 text-stone-600 hover:text-forest"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={busy || stock <= 0}
              onClick={() => handleAction(false)}
              className="flex-1 py-3.5 px-6 rounded-full border-2 border-forest text-forest hover:bg-forest hover:text-white disabled:opacity-40 font-bold text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <ShoppingBag className="w-4 h-4" /> Add to Cart
            </button>
            <button
              type="button"
              disabled={busy || stock <= 0}
              onClick={() => handleAction(true)}
              className="flex-1 py-3.5 px-6 rounded-full bg-gold hover:bg-gold-light text-white disabled:opacity-40 font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md transition"
            >
              <Zap className="w-4 h-4" /> Buy Now
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-stone-100 flex items-center gap-2 text-xs text-stone-500">
            <ShieldCheck className="w-4 h-4 text-forest" />
            15-minute server-side stock reservation &bull; Secure Razorpay checkout
          </div>
        </div>
      </div>

      {/* Tabs: Benefits / Ingredients / Storage */}
      <div className="mt-10 bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-8 shadow-xs">
        <div className="flex gap-2 border-b border-stone-200 pb-4 mb-6">
          {(["benefits", "ingredients", "storage"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition ${
                activeTab === tab
                  ? "bg-forest text-white"
                  : "bg-ivory text-stone-600 hover:bg-sand"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {activeTab === "benefits" && (
          <ul className="grid sm:grid-cols-2 gap-3">
            {product.benefits.length > 0 ? (
              product.benefits.map((b, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-stone-700">
                  <CheckCircle2 className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))
            ) : (
              <p className="text-sm text-stone-500">100% pure estate-grade spice.</p>
            )}
          </ul>
        )}

        {activeTab === "ingredients" && (
          <ul className="grid sm:grid-cols-2 gap-3">
            {product.ingredients.length > 0 ? (
              product.ingredients.map((ing, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-stone-700">
                  <CheckCircle2 className="w-4 h-4 text-gold shrink-0 mt-0.5" />
                  <span>{ing}</span>
                </li>
              ))
            ) : (
              <p className="text-sm text-stone-500">Single-origin whole spice.</p>
            )}
          </ul>
        )}

        {activeTab === "storage" && (
          <p className="text-sm text-stone-700 leading-relaxed">
            {product.storage_info ||
              "Store in a cool, dry place away from direct sunlight in an airtight container."}
          </p>
        )}
      </div>

      {/* Reviews */}
      <div className="mt-10 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-8 h-fit">
          <h3 className="font-display text-2xl font-bold text-ink mb-4">
            Write a Review
          </h3>
          <form onSubmit={submitReview} className="space-y-4">
            <div>
              <label className="text-xs font-bold uppercase text-stone-500 block mb-2">
                Rating
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating
                          ? "fill-amber-400 text-amber-400"
                          : "text-stone-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-stone-500 block mb-2">
                Comment
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your experience with aroma and quality..."
                className="w-full rounded-2xl border border-stone-200 p-3 text-sm outline-none focus:border-forest"
              />
            </div>
            <button
              type="submit"
              disabled={submittingReview}
              className="w-full py-3 rounded-full bg-forest hover:bg-forest-light text-white font-bold text-sm transition"
            >
              {submittingReview ? "Saving..." : "Submit Review"}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h3 className="font-display text-2xl font-bold text-ink">
            Customer Reviews ({reviews.length})
          </h3>
          {reviews.length === 0 ? (
            <div className="bg-white rounded-3xl border border-stone-200 p-8 text-center text-sm text-stone-500">
              No reviews yet. Be the first to review {product.name}!
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-white rounded-2xl border border-stone-200/80 p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-ink">
                    {rev.user_name}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= rev.rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-stone-200"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {rev.comment && (
                  <p className="text-sm text-stone-600 mt-2">{rev.comment}</p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
