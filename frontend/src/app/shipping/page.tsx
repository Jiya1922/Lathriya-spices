import React from "react";

export default function ShippingPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-14 space-y-5">
      <h1 className="font-display text-4xl font-bold text-ink">Shipping Policy</h1>
      <div className="bg-white rounded-3xl border border-stone-200 p-8 space-y-4 text-sm text-stone-700 leading-relaxed">
        <p>All orders are dispatched within 1–2 business days from our Kerala facility via India Post or trusted courier partners.</p>
        <p>Standard delivery across India takes 3–7 business days depending on destination pincode. Tracking numbers are emailed automatically once dispatched.</p>
      </div>
    </div>
  );
}
