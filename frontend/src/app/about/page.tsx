import React from "react";
import Link from "next/link";
import { Leaf, ShieldCheck, Award } from "lucide-react";

export default function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <div className="text-center max-w-2xl mx-auto">
        <span className="text-xs font-bold uppercase tracking-widest text-gold">
          Our Heritage
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-ink mt-1">
          Rooted in Idukki&apos;s Spice Hills
        </h1>
        <p className="text-stone-600 mt-4 leading-relaxed">
          Lathriya Spices partners directly with smallholder estates in Kerala&apos;s
          Western Ghats to bring sun-cured, high-essential-oil spices straight to
          your kitchen without middlemen.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {[
          {
            icon: Leaf,
            title: "Single-Origin Purity",
            desc: "Every batch is traced to specific harvest lots in Idukki, ensuring authentic aroma and zero adulteration.",
          },
          {
            icon: Award,
            title: "Small-Batch Milling",
            desc: "Ground at low temperatures in small quantities so volatile oils and natural flavors remain intact.",
          },
          {
            icon: ShieldCheck,
            title: "FSSAI Certified",
            desc: "Hygienically graded, lab-tested, and sealed in food-grade moisture-barrier pouches.",
          },
        ].map((c) => (
          <div
            key={c.title}
            className="bg-white rounded-3xl border border-stone-200/80 p-6 shadow-xs"
          >
            <c.icon className="w-8 h-8 text-forest mb-4" />
            <h2 className="font-display text-xl font-bold text-ink">
              {c.title}
            </h2>
            <p className="text-sm text-stone-600 mt-2 leading-relaxed">
              {c.desc}
            </p>
          </div>
        ))}
      </div>

      <div className="text-center">
        <Link
          href="/shop"
          className="inline-flex px-7 py-3.5 rounded-full bg-forest hover:bg-forest-light text-white font-bold text-sm transition"
        >
          Explore Our Spices
        </Link>
      </div>
    </div>
  );
}
