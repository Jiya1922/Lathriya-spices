"use client";

import React, { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { Lock, Clock, AlertTriangle, ShieldCheck } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { apiFetch, ApiError, redirectToGoogleLogin } from "@/lib/api";
import { LocationSelects } from "@/components/LocationSelects";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: { error?: { description?: string } }) => void) => void;
    };
  }
}

export default function CheckoutPage() {
  const router = useRouter();
  const {
    authenticated,
    authLoading,
    user,
    profile,
    cartItems,
    cartSubtotal,
    refreshCart,
    showToast,
  } = useStore();

  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [stateVal, setStateVal] = useState("Kerala");
  const [districtVal, setDistrictVal] = useState("");
  const [pincode, setPincode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setFirstName((v) => v || user.first_name || "");
      setLastName((v) => v || user.last_name || "");
    }
    if (profile) {
      setPhone((v) => v || profile.phone || "");
      setAddress((v) => v || profile.address || "");
      if (profile.state) setStateVal(profile.state);
      if (profile.district) setDistrictVal(profile.district);
      setPincode((v) => v || profile.pincode || "");
    }
  }, [user, profile]);

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <div className="h-96 rounded-3xl bg-white border border-stone-200 animate-pulse" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-white rounded-3xl border border-stone-200 p-10 shadow-xs">
          <Lock className="w-11 h-11 text-forest mx-auto mb-4" />
          <h1 className="font-display text-3xl font-bold text-ink">
            Sign in to Complete Checkout
          </h1>
          <p className="text-sm text-stone-600 mt-2 mb-6">
            Sign in with your Google account so we can securely save your order,
            track delivery, and generate your PDF receipt.
          </p>
          <button
            type="button"
            onClick={() => redirectToGoogleLogin("/checkout")}
            className="px-7 py-3.5 rounded-xl bg-forest hover:bg-forest-light text-white font-bold text-sm shadow-sm transition-colors"
          >
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (cartItems.length === 0) {
      showToast("Your cart is empty.", true);
      router.push("/shop");
      return;
    }

    setSubmitting(true);
    try {
      // 1. Create Idempotent Order
      const orderRes = await apiFetch<{
        success: boolean;
        order_id: number;
        order_number: string;
        amount: number;
      }>("/api/checkout/", {
        method: "POST",
        idempotencyKey: idempotencyKeyRef.current,
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          email: user?.email || "",
          phone,
          address,
          state: stateVal,
          district: districtVal,
          pincode,
        }),
      });

      // 2. Create Server-Authoritative Razorpay Order
      const rzpRes = await apiFetch<{
        success: boolean;
        test_bypass?: boolean;
        razorpay_key?: string;
        razorpay_order: { id: string; amount: number; currency: string };
      }>("/api/create-razorpay-order/", {
        method: "POST",
        body: JSON.stringify({ order_id: orderRes.order_id }),
      });

      const completeVerification = async (paymentPayload: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verifyRes = await apiFetch<{
            success: boolean;
            redirect_url: string;
          }>("/api/verify-payment/", {
            method: "POST",
            body: JSON.stringify({
              order_id: orderRes.order_id,
              ...paymentPayload,
            }),
          });
          await refreshCart();
          if (verifyRes.success && verifyRes.redirect_url) {
            router.push(verifyRes.redirect_url.replace(/\/$/, ""));
          } else {
            showToast("Payment verification failed.", true);
            setSubmitting(false);
          }
        } catch (err) {
          const apiErr = err as ApiError;
          showToast(apiErr.message || "Payment verification failed.", true);
          setSubmitting(false);
        }
      };

      if (rzpRes.test_bypass) {
        const confirmed = window.confirm(
          `Test Payment Bypass Active: Simulate successful payment for Order #${orderRes.order_number} (₹${orderRes.amount.toFixed(2)})?`
        );
        if (!confirmed) {
          setSubmitting(false);
          return;
        }
        await completeVerification({
          razorpay_order_id: rzpRes.razorpay_order.id,
          razorpay_payment_id: `pay_test_${Date.now()}`,
          razorpay_signature: "TEST_BYPASS_SIG",
        });
        return;
      }

      if (!window.Razorpay || !rzpRes.razorpay_key) {
        showToast("Payment gateway is unavailable. Please try again later.", true);
        setSubmitting(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: rzpRes.razorpay_key,
        amount: rzpRes.razorpay_order.amount,
        currency: rzpRes.razorpay_order.currency || "INR",
        order_id: rzpRes.razorpay_order.id,
        name: "Lathriya Spices",
        description: `Order #${orderRes.order_number}`,
        image: "/static/images/main_logo.png",
        handler: completeVerification,
        modal: {
          ondismiss: () => setSubmitting(false),
        },
        prefill: {
          name: `${firstName} ${lastName}`.trim(),
          email: user?.email || "",
          contact: phone,
        },
        theme: { color: "#144519" },
      });

      rzp.on("payment.failed", (resp) => {
        showToast(
          resp?.error?.description || "Payment failed. Please try again.",
          true
        );
        setSubmitting(false);
      });
      rzp.open();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.profileIncomplete && apiErr.redirectUrl) {
        showToast(apiErr.message, true);
        router.push(apiErr.redirectUrl);
        return;
      }
      showToast(apiErr.message || "Checkout failed.", true);
      setSubmitting(false);
    }
  }

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-8">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
            Secure Checkout
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Signed in as <span className="font-semibold text-forest">{user?.email}</span>
          </p>
        </div>

        {!profile?.is_complete && (
          <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-3 text-sm text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              Complete your delivery details below — they will also be saved to your profile for faster future orders.
            </span>
          </div>
        )}

        <form onSubmit={handleCheckout} className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-8 shadow-xs space-y-5">
            <h2 className="font-display text-2xl font-bold text-ink">
              Delivery Details
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold uppercase text-stone-500 block mb-1.5">
                  First Name *
                </label>
                <input
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-stone-500 block mb-1.5">
                  Last Name
                </label>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold uppercase text-stone-500 block mb-1.5">
                  10-Digit Mobile *
                </label>
                <input
                  required
                  pattern="\d{10}"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-stone-500 block mb-1.5">
                  Email
                </label>
                <input
                  readOnly
                  value={user?.email || ""}
                  className="w-full rounded-xl border border-stone-200 bg-ivory px-3.5 py-2.5 text-sm text-stone-500"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold uppercase text-stone-500 block mb-1.5">
                Full Street Address *
              </label>
              <textarea
                required
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House No, Street, Locality, Landmark"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-forest"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <LocationSelects
                stateValue={stateVal}
                districtValue={districtVal}
                onStateChange={setStateVal}
                onDistrictChange={setDistrictVal}
              />
              <div>
                <label className="text-xs font-bold uppercase text-stone-500 block mb-1.5">
                  6-Digit Pincode *
                </label>
                <input
                  required
                  pattern="\d{6}"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="685551"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-8 shadow-sm sticky top-24 space-y-5">
              <h2 className="font-display text-2xl font-bold text-ink">
                Order Summary
              </h2>

              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-amber-900">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                Items held in reserve for 15 mins
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-stone-100">
                {cartItems.map((item) => (
                  <div
                    key={item.variant_id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.image_url}
                        alt={item.product_name}
                        className="w-11 h-11 object-contain rounded-lg border border-stone-100 bg-ivory"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-ink truncate">
                          {item.product_name}
                        </div>
                        <div className="text-xs text-stone-500">
                          {item.variant_weight} &times; {item.quantity}
                        </div>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-forest">
                      ₹{item.item_total.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-stone-200 pt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-stone-600">Delivery</span>
                  <span className="font-bold text-forest">FREE</span>
                </div>
                <div className="flex justify-between text-xl font-extrabold text-ink pt-1">
                  <span>Total Payable</span>
                  <span className="text-forest">₹{cartSubtotal.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || cartItems.length === 0}
                className="w-full py-4 rounded-full bg-gold hover:bg-gold-light disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg transition"
              >
                <Lock className="w-4 h-4" />
                {submitting ? "Processing Payment..." : "Pay Securely with Razorpay"}
              </button>

              <div className="flex items-center justify-center gap-2 text-xs text-stone-500">
                <ShieldCheck className="w-4 h-4 text-forest" />
                256-bit HMAC Verified Payment &bull; Idempotent Checkout
              </div>
            </div>
          </div>
        </form>
      </div>
    </>
  );
}
