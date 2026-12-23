"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Mail,
  FileDown,
  RefreshCw,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { apiFetch, ApiError, redirectToGoogleLogin } from "@/lib/api";
import type { Order, Product } from "@/types/store";

interface OverviewData {
  kpis: {
    total_revenue: number;
    paid_orders: number;
    pending_orders: number;
    total_products: number;
    low_stock_count: number;
    unread_messages: number;
  };
  low_stock: {
    id: number;
    product_name: string;
    weight: string;
    stock_quantity: number;
  }[];
  recent_orders: Order[];
}

interface AdminMessage {
  id: number;
  name: string;
  email: string;
  phone: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

type TabKey = "overview" | "orders" | "inventory" | "messages";

function getStatusDotColor(status: string): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-600";
    case "PENDING":
      return "bg-amber-600";
    case "FAILED":
      return "bg-red-600";
    default:
      return "bg-stone-400";
  }
}

function StatusDot({ status }: { status: string }) {
  const color = getStatusDotColor(status);
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-stone-700">
      <span className={`w-2 h-2 rounded-full ${color}`} />
      {status}
    </span>
  );
}

export default function EnterpriseDashboardPage() {
  const { authenticated, authLoading, user, showToast, invalidateCatalog } = useStore();
  const [tab, setTab] = useState<TabKey>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [trackingDrafts, setTrackingDrafts] = useState<Record<number, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<number, string>>({});
  const [variantDrafts, setVariantDrafts] = useState<
    Record<number, { price: string; stock: string }>
  >({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, ord, prod, msg] = await Promise.all([
        apiFetch<OverviewData>("/api/admin/overview/"),
        apiFetch<{ orders: Order[] }>("/api/admin/orders/"),
        apiFetch<{ products: Product[] }>("/api/admin/products/"),
        apiFetch<{ messages: AdminMessage[] }>("/api/admin/messages/"),
      ]);
      setOverview(ov);
      setOrders(ord.orders || []);
      setProducts(prod.products || []);
      setMessages(msg.messages || []);

      const tMap: Record<number, string> = {};
      const sMap: Record<number, string> = {};
      for (const o of ord.orders || []) {
        tMap[o.id] = o.tracking_number || "";
        sMap[o.id] = o.status;
      }
      setTrackingDrafts(tMap);
      setStatusDrafts(sMap);

      const vMap: Record<number, { price: string; stock: string }> = {};
      for (const p of prod.products || []) {
        for (const v of p.variants) {
          vMap[v.id] = {
            price: String(v.price),
            stock: String(v.stock_quantity),
          };
        }
      }
      setVariantDrafts(vMap);
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Failed to load admin console.", true);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      redirectToGoogleLogin("/dashboard");
      return;
    }
    if (user?.is_staff) {
      loadAll();
    } else {
      setLoading(false);
    }
  }, [authenticated, authLoading, user, loadAll]);

  async function saveOrder(orderId: number) {
    try {
      const res = await apiFetch<{ success: boolean; order: Order }>(
        `/api/admin/orders/${orderId}/`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: statusDrafts[orderId],
            tracking_number: trackingDrafts[orderId],
          }),
        }
      );
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? res.order : o))
      );
      showToast("Order updated. Dispatch notification queued if tracking added.");
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Could not update order.", true);
    }
  }

  async function saveVariant(variantId: number) {
    const draft = variantDrafts[variantId];
    if (!draft) return;
    try {
      await apiFetch(`/api/admin/variants/${variantId}/`, {
        method: "PATCH",
        body: JSON.stringify({
          price: Number(draft.price),
          stock_quantity: Number(draft.stock),
        }),
      });
      invalidateCatalog();
      showToast("Inventory updated and storefront cache invalidated.");
      await loadAll();
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Could not update variant.", true);
    }
  }

  async function toggleMessageRead(id: number) {
    try {
      const res = await apiFetch<{ success: boolean; is_read: boolean }>(
        `/api/admin/messages/${id}/`,
        { method: "PATCH", body: JSON.stringify({}) }
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, is_read: res.is_read } : m))
      );
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Failed to update message.", true);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-96 rounded-2xl bg-white border border-stone-200 animate-pulse" />
      </div>
    );
  }

  if (!user?.is_staff) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="bg-white rounded-2xl border border-stone-200 p-10">
          <h1 className="font-display text-2xl font-bold text-ink">
            Staff Authorization Required
          </h1>
          <p className="text-sm text-stone-600 mt-2">
            Your account does not have enterprise administrator permissions.
          </p>
        </div>
      </div>
    );
  }

  const visibleOrders =
    statusFilter === "ALL"
      ? orders
      : orders.filter((o) => o.status === statusFilter);

  const navItems: { key: TabKey; label: string; icon: React.ElementType }[] = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "orders", label: "Orders", icon: ShoppingCart },
    { key: "inventory", label: "Inventory", icon: Package },
    { key: "messages", label: "Messages", icon: Mail },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-stone-200">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-stone-500">
            Enterprise Operations
          </span>
          <h1 className="font-display text-3xl font-bold text-ink mt-0.5">
            Store Management Console
          </h1>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-ink transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Data
        </button>
      </div>

      <div className="mt-8 grid lg:grid-cols-12 gap-8">
        {/* Clean Enterprise Sidebar */}
        <aside className="lg:col-span-3 space-y-1">
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                  active
                    ? "bg-stone-900 text-white"
                    : "text-stone-700 hover:bg-stone-200/60"
                }`}
              >
                <item.icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Workspace */}
        <section className="lg:col-span-9 space-y-6">
          {tab === "overview" && overview && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  {
                    label: "Settled Revenue",
                    value: `₹${overview.kpis.total_revenue.toFixed(2)}`,
                  },
                  {
                    label: "Paid Orders",
                    value: String(overview.kpis.paid_orders),
                  },
                  {
                    label: "Pending Orders",
                    value: String(overview.kpis.pending_orders),
                  },
                  {
                    label: "Low Stock Variants",
                    value: String(overview.kpis.low_stock_count),
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white rounded-2xl border border-stone-200 p-5"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                      {kpi.label}
                    </div>
                    <div className="text-2xl font-extrabold text-ink mt-2">
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-stone-200 p-6">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500 mb-4">
                    Low Stock Alerts
                  </h2>
                  {overview.low_stock.length === 0 ? (
                    <p className="text-sm text-stone-500">
                      All variants are adequately stocked.
                    </p>
                  ) : (
                    <div className="divide-y divide-stone-100 text-sm">
                      {overview.low_stock.map((v) => (
                        <div
                          key={v.id}
                          className="py-2.5 flex items-center justify-between"
                        >
                          <span className="font-medium text-ink">
                            {v.product_name} ({v.weight})
                          </span>
                          <span className="font-bold text-stone-900">
                            {v.stock_quantity} units
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-stone-200 p-6">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500 mb-4">
                    Recent Orders
                  </h2>
                  <div className="divide-y divide-stone-100 text-sm">
                    {overview.recent_orders.map((o) => (
                      <div
                        key={o.id}
                        className="py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-ink">
                            {o.order_number}
                          </div>
                          <div className="text-xs text-stone-500">
                            {o.first_name} {o.last_name}
                          </div>
                        </div>
                        <StatusDot status={o.status} />
                        <span className="font-bold text-ink">
                          ₹{o.total_amount.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === "orders" && (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
              <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-ink">
                  Order Fulfillment ({visibleOrders.length})
                </h2>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="text-xs font-semibold border border-stone-300 rounded-lg px-3 py-1.5 bg-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PAID">Paid</option>
                  <option value="PENDING">Pending</option>
                  <option value="FAILED">Failed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
                    <tr>
                      <th className="px-5 py-3">Order</th>
                      <th className="px-5 py-3">Customer</th>
                      <th className="px-5 py-3">Total</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Tracking</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {visibleOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-stone-50/60">
                        <td className="px-5 py-3.5 font-bold text-ink">
                          {order.order_number}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-ink">
                            {order.first_name} {order.last_name}
                          </div>
                          <div className="text-xs text-stone-500">
                            {order.email}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-bold">
                          ₹{order.total_amount.toFixed(2)}
                        </td>
                        <td className="px-5 py-3.5">
                          <select
                            value={statusDrafts[order.id] || order.status}
                            onChange={(e) =>
                              setStatusDrafts((p) => ({
                                ...p,
                                [order.id]: e.target.value,
                              }))
                            }
                            className="text-xs font-semibold border border-stone-300 rounded-lg px-2 py-1 bg-white"
                          >
                            <option value="PENDING">PENDING</option>
                            <option value="PAID">PAID</option>
                            <option value="FAILED">FAILED</option>
                            <option value="CANCELLED">CANCELLED</option>
                          </select>
                        </td>
                        <td className="px-5 py-3.5">
                          <input
                            type="text"
                            value={trackingDrafts[order.id] ?? ""}
                            onChange={(e) =>
                              setTrackingDrafts((p) => ({
                                ...p,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="Enter tracking #"
                            className="w-36 text-xs border border-stone-300 rounded-lg px-2.5 py-1.5"
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => saveOrder(order.id)}
                            className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-700 text-white text-xs font-semibold transition-colors"
                          >
                            Save
                          </button>
                          {order.receipt_url && (
                            <a
                              href={order.receipt_url}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                            >
                              <FileDown className="w-3.5 h-3.5" /> PDF
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "inventory" && (
            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
              <div className="p-5 border-b border-stone-200">
                <h2 className="text-base font-bold text-ink">
                  Catalog & Variant Inventory
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
                    <tr>
                      <th className="px-5 py-3">Product</th>
                      <th className="px-5 py-3">Pack</th>
                      <th className="px-5 py-3">Price (₹)</th>
                      <th className="px-5 py-3">Stock</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {products.flatMap((p) =>
                      p.variants.map((v) => (
                        <tr key={v.id} className="hover:bg-stone-50/60">
                          <td className="px-5 py-3 font-semibold text-ink">
                            {p.name}
                          </td>
                          <td className="px-5 py-3 text-stone-600">
                            {v.weight}
                          </td>
                          <td className="px-5 py-3">
                            <input
                              type="number"
                              step="0.01"
                              value={variantDrafts[v.id]?.price ?? String(v.price)}
                              onChange={(e) =>
                                setVariantDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: {
                                    ...prev[v.id],
                                    price: e.target.value,
                                  },
                                }))
                              }
                              className="w-24 text-xs border border-stone-300 rounded-lg px-2.5 py-1.5"
                            />
                          </td>
                          <td className="px-5 py-3">
                            <input
                              type="number"
                              value={
                                variantDrafts[v.id]?.stock ??
                                String(v.stock_quantity)
                              }
                              onChange={(e) =>
                                setVariantDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: {
                                    ...prev[v.id],
                                    stock: e.target.value,
                                  },
                                }))
                              }
                              className="w-20 text-xs border border-stone-300 rounded-lg px-2.5 py-1.5"
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => saveVariant(v.id)}
                              className="px-3 py-1.5 rounded-lg bg-forest hover:bg-forest-light text-white text-xs font-semibold transition-colors"
                            >
                              Update
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "messages" && (
            <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100">
              <div className="p-5">
                <h2 className="text-base font-bold text-ink">
                  Customer Inquiries ({messages.length})
                </h2>
              </div>
              {messages.length === 0 ? (
                <p className="p-8 text-center text-sm text-stone-500">
                  No contact messages yet.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className="p-5 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            m.is_read ? "bg-stone-300" : "bg-forest"
                          }`}
                        />
                        <span className="font-bold text-sm text-ink">
                          {m.name}
                        </span>
                        <span className="text-xs text-stone-500">
                          {m.email}
                        </span>
                      </div>
                      <p className="text-sm text-stone-700">{m.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleMessageRead(m.id)}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 shrink-0"
                    >
                      {m.is_read ? "Mark Unread" : "Mark Read"}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
