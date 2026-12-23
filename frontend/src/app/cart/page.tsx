"use client";

import React from "react";
import Link from "next/link";
import { Trash2, Plus, Minus, ShoppingBag, Clock, ArrowRight } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { redirectToGoogleLogin } from "@/lib/api";

export default function CartPage() {
  const {
    authenticated,
    authLoading,
    cartItems,
    cartSubtotal,
    updateCartQty,
    removeCartItem,
    clearCart,
  } = useStore();

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <div className="h-64 rounded-3xl bg-white border border-stone-200 animate-pulse" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-white rounded-3xl border border-stone-200 p-10 shadow-sm">
          <ShoppingBag className="w-12 h-12 text-forest mx-auto mb-4" />
          <h1 className="font-display text-3xl font-bold text-ink">
            Sign in to View Your Cart
          </h1>
          <p className="text-sm text-stone-600 mt-2 mb-6">
            Your cart items and 15-minute stock reservations are stored securely on our server.
          </p>
          <button
            type="button"
            onClick={() => redirectToGoogleLogin("/cart")}
            className="px-7 py-3 rounded-full bg-forest hover:bg-forest-light text-white font-bold text-sm shadow transition"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
            Your Spice Basket
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Server-side reserved inventory &bull; Free delivery across India
          </p>
        </div>
        {cartItems.length > 0 && (
          <button
            type="button"
            onClick={clearCart}
            className="px-4 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Cart
          </button>
        )}
      </div>

      {cartItems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-stone-200 p-14 text-center">
          <ShoppingBag className="w-12 h-12 text-stone-300 mx-auto mb-4" />
          <h2 className="font-display text-2xl font-bold text-ink">
            Your cart is empty
          </h2>
          <p className="text-sm text-stone-500 mt-2 mb-6">
            Browse our collection of single-origin Kerala spices.
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-forest hover:bg-forest-light text-white font-bold text-sm transition"
          >
            Shop Spices <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-amber-900">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              Items are held in your server-side reserve for 15 minutes.
            </div>

            {cartItems.map((item) => (
              <div
                key={item.variant_id}
                className="bg-white rounded-3xl border border-stone-200/80 p-5 flex flex-col sm:flex-row items-center gap-5 shadow-xs"
              >
                <img
                  src={item.image_url || "/static/images/main_logo.png"}
                  alt={item.product_name}
                  className="w-24 h-24 object-contain rounded-2xl bg-ivory border border-stone-100 shrink-0"
                />
                <div className="flex-1 text-center sm:text-left">
                  <Link
                    href={`/product/${encodeURIComponent(item.product_slug)}`}
                    className="font-display text-lg font-bold text-ink hover:text-forest"
                  >
                    {item.product_name}
                  </Link>
                  <div className="text-xs text-stone-500 mt-1">
                    Pack: <span className="font-semibold">{item.variant_weight}</span> &bull; ₹{item.price.toFixed(2)} each
                  </div>
                </div>

                <div className="inline-flex items-center border border-stone-200 rounded-full bg-ivory px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.variant_id, item.quantity - 1)}
                    className="p-2 text-stone-600 hover:text-forest"
                    aria-label="Decrease"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-3 text-sm font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.variant_id, item.quantity + 1)}
                    className="p-2 text-stone-600 hover:text-forest"
                    aria-label="Increase"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-right min-w-[90px]">
                  <div className="text-lg font-extrabold text-forest">
                    ₹{item.item_total.toFixed(2)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => removeCartItem(item.variant_id)}
                  className="p-2 text-stone-400 hover:text-red-600 transition"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4">
            <div className="bg-white rounded-3xl border border-stone-200/80 p-6 shadow-sm sticky top-24 space-y-4">
              <h2 className="font-display text-2xl font-bold text-ink">
                Order Summary
              </h2>
              <div className="space-y-2.5 text-sm border-b border-stone-100 pb-4">
                <div className="flex justify-between">
                  <span className="text-stone-600">Items Subtotal</span>
                  <span className="font-bold">₹{cartSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Delivery</span>
                  <span className="font-bold text-forest">FREE</span>
                </div>
              </div>
              <div className="flex justify-between text-xl font-extrabold text-ink">
                <span>Total</span>
                <span className="text-forest">₹{cartSubtotal.toFixed(2)}</span>
              </div>
              <Link
                href="/checkout"
                className="w-full py-3.5 rounded-full bg-gold hover:bg-gold-light text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md transition"
              >
                Proceed to Checkout <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
