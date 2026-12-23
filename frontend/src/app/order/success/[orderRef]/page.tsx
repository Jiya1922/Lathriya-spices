"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileDown, Package, ArrowRight } from "lucide-react";
import type { Order } from "@/types/store";
import { apiFetch } from "@/lib/api";

export default function OrderSuccessPage({
  params,
}: {
  params: Promise<{ orderRef: string }>;
}) {
  const { orderRef } = use(params);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(orderRef)}/`)
      .then((res) => setOrder(res.order))
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [orderRef]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <div className="h-80 rounded-3xl bg-white border border-stone-200 animate-pulse" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-ink">
          Order not found
        </h1>
        <Link
          href="/profile"
          className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-forest text-white text-sm font-semibold"
        >
          View My Orders
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
      <div className="bg-white rounded-3xl border border-stone-200/80 p-8 sm:p-10 shadow-sm text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-forest flex items-center justify-center mx-auto mb-5">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <span className="text-xs font-bold uppercase tracking-widest text-gold">
          Order Confirmed
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink mt-1">
          Thank you, {order.first_name}!
        </h1>
        <p className="text-sm text-stone-600 mt-2">
          Order Reference:{" "}
          <span className="font-bold text-forest">{order.order_number}</span>
        </p>

        <div className="mt-8 text-left bg-ivory rounded-2xl border border-stone-200/80 p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500">
            <Package className="w-4 h-4 text-forest" /> Items Ordered
          </div>
          {order.items.map((item) => (
            <div
              key={item.id}
              className="flex justify-between text-sm border-b border-stone-200/60 pb-2 last:border-0 last:pb-0"
            >
              <span>
                {item.product_name} &times; {item.quantity}
              </span>
              <span className="font-bold text-forest">
                ₹{item.subtotal.toFixed(2)}
              </span>
            </div>
          ))}
          <div className="flex justify-between text-base font-extrabold text-ink pt-2 border-t border-stone-200">
            <span>Total Paid</span>
            <span className="text-forest">₹{order.total_amount.toFixed(2)}</span>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-4">
          {order.receipt_url && (
            <a
              href={order.receipt_url}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-forest hover:bg-forest-light text-white font-bold text-sm shadow transition"
            >
              <FileDown className="w-4 h-4" /> Download PDF Receipt
            </a>
          )}
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-stone-300 hover:bg-sand text-ink font-semibold text-sm transition"
          >
            Continue Shopping <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
