import React from "react";

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-14 space-y-5">
      <h1 className="font-display text-4xl font-bold text-ink">Privacy Policy</h1>
      <div className="bg-white rounded-3xl border border-stone-200 p-8 space-y-4 text-sm text-stone-700 leading-relaxed">
        <p>Lathriya Spices collects only the information necessary to authenticate your account, fulfill orders, and deliver receipts.</p>
        <p>Payments are processed securely via Razorpay; we never store card or UPI credentials on our servers.</p>
      </div>
    </div>
  );
}
