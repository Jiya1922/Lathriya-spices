"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileDown, PackageCheck, Save, Truck } from "lucide-react";
import type { Order, UserProfile } from "@/types/store";
import { useStore } from "@/context/StoreContext";
import { apiFetch, ApiError, redirectToGoogleLogin } from "@/lib/api";
import { LocationSelects } from "@/components/LocationSelects";

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next");
  const { authenticated, authLoading, refreshAuth, showToast } = useStore();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [stateVal, setStateVal] = useState("Kerala");
  const [districtVal, setDistrictVal] = useState("");
  const [pincode, setPincode] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated) {
      redirectToGoogleLogin("/profile");
      return;
    }
    apiFetch<{ profile: UserProfile; orders: Order[] }>("/api/profile/")
      .then((data) => {
        setFirstName(data.profile.first_name || "");
        setLastName(data.profile.last_name || "");
        setEmail(data.profile.email || "");
        setPhone(data.profile.phone || "");
        setAddress(data.profile.address || "");
        setStateVal(data.profile.state || "Kerala");
        setDistrictVal(data.profile.district || "");
        setPincode(data.profile.pincode || "");
        setOrders(data.orders || []);
      })
      .finally(() => setLoading(false));
  }, [authenticated, authLoading]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/profile/", {
        method: "POST",
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          phone,
          address,
          state: stateVal,
          district: districtVal,
          pincode,
        }),
      });
      await refreshAuth();
      showToast("Profile updated successfully!");
      if (nextUrl && nextUrl.startsWith("/") && !nextUrl.startsWith("//")) {
        router.push(nextUrl);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Failed to update profile.", true);
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16">
        <div className="h-96 rounded-3xl bg-white border border-stone-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid lg:grid-cols-12 gap-8">
      <div className="lg:col-span-5 bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-8 shadow-xs h-fit">
        <h1 className="font-display text-2xl font-bold text-ink mb-5">
          Delivery Profile
        </h1>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
                First Name
              </label>
              <input
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
                Last Name
              </label>
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
              Email
            </label>
            <input
              readOnly
              value={email}
              className="w-full rounded-xl border border-stone-200 bg-ivory px-3 py-2 text-sm text-stone-500"
            />
          </div>

          <div>
            <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
              10-Digit Mobile
            </label>
            <input
              required
              pattern="\d{10}"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
              Address
            </label>
            <textarea
              required
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <LocationSelects
              stateValue={stateVal}
              districtValue={districtVal}
              onStateChange={setStateVal}
              onDistrictChange={setDistrictVal}
              labelClassName="text-xs font-bold uppercase text-stone-500 block mb-1"
              selectClassName="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm bg-white"
            />
          </div>

          <div>
            <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
              6-Digit Pincode
            </label>
            <input
              required
              pattern="\d{6}"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-full bg-forest hover:bg-forest-light text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 space-y-4">
        <h2 className="font-display text-2xl font-bold text-ink">
          Order History ({orders.length})
        </h2>
        {orders.length === 0 ? (
          <div className="bg-white rounded-3xl border border-stone-200 p-10 text-center text-sm text-stone-500">
            You haven&apos;t placed any orders yet.
          </div>
        ) : (
          orders.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-3xl border border-stone-200/80 p-6 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-forest" />
                  <span className="font-bold text-ink">{order.order_number}</span>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    order.status === "PAID"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {order.status}
                </span>
              </div>

              <div className="text-xs text-stone-500">
                Placed on {new Date(order.created_at).toLocaleDateString()} &bull; Total:{" "}
                <span className="font-bold text-forest">
                  ₹{order.total_amount.toFixed(2)}
                </span>
              </div>

              <div className="text-sm text-stone-700 space-y-1 bg-ivory rounded-xl p-3">
                {order.items.map((it) => (
                  <div key={it.id} className="flex justify-between">
                    <span>
                      {it.product_name} &times; {it.quantity}
                    </span>
                    <span className="font-semibold">₹{it.subtotal.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {order.tracking_number ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest">
                    <Truck className="w-4 h-4" /> Tracking: {order.tracking_number}
                  </span>
                ) : (
                  <span className="text-xs text-stone-400">
                    Tracking number will appear once dispatched
                  </span>
                )}
                {order.receipt_url && (
                  <a
                    href={order.receipt_url}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-forest text-white text-xs font-bold hover:bg-forest-light transition"
                  >
                    <FileDown className="w-3.5 h-3.5" /> PDF Receipt
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-16 text-center text-stone-500">
          Loading profile...
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
