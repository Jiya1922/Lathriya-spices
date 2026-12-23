"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, Leaf, Mail, MapPin, ArrowUpRight } from "lucide-react";
import { useStore } from "@/context/StoreContext";

export function Footer() {
  const { site } = useStore();
  const storeName = site?.store_name || "Lathriya Spices";
  const [firstWord, ...restWords] = storeName.split(" ");
  const secondWord = restWords.join(" ");

  return (
    <footer className="bg-[#0b240e] text-ivory/90 border-t border-white/10">
      {/* Top Hairline Accent */}
      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-gold/70 to-transparent" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Brand Column */}
          <div className="lg:col-span-5 space-y-5">
            <div className="flex items-center gap-3">
              <img
                src="/static/images/main_logo.png"
                alt={storeName}
                className="h-10 w-10 object-contain rounded-xl bg-white/10 p-1.5 border border-white/15"
              />
              <div className="font-display text-2xl font-bold tracking-tight text-white">
                {firstWord}{" "}
                {secondWord && (
                  <span className="text-gold-light">{secondWord}</span>
                )}
              </div>
            </div>

            <p className="text-sm text-ivory/70 leading-relaxed max-w-md">
              {site?.tagline ||
                "Single-origin spices sourced directly from the misty estates of Idukki, Kerala. Hand-graded for aroma, potency, and peak essential oils."}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-5 text-xs text-ivory/75">
              <span className="inline-flex items-center gap-2 font-medium">
                <ShieldCheck className="w-4 h-4 text-gold-light" />
                FSSAI Certified
              </span>
              <span className="inline-flex items-center gap-2 font-medium">
                <Leaf className="w-4 h-4 text-gold-light" />
                Zero Additives
              </span>
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-light mb-5">
                Collection
              </h4>
              <ul className="space-y-3 text-sm text-ivory/75">
                {[
                  { href: "/shop", label: "Shop All Spices" },
                  { href: "/about", label: "Estate Heritage" },
                  { href: "/cart", label: "Spice Basket" },
                  { href: "/profile", label: "Orders & Receipts" },
                ].map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex items-center gap-1 hover:text-white transition-colors"
                    >
                      <span>{link.label}</span>
                      <ArrowUpRight className="w-3 h-3 opacity-40" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-light mb-5">
                Policies
              </h4>
              <ul className="space-y-3 text-sm text-ivory/75">
                {[
                  { href: "/shipping", label: "Shipping Policy" },
                  { href: "/refund", label: "Refund & Returns" },
                  { href: "/privacy", label: "Privacy Policy" },
                  { href: "/terms", label: "Terms of Service" },
                ].map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="hover:text-white transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-light mb-5">
                Concierge
              </h4>
              <div className="space-y-3.5 text-sm text-ivory/75">
                {site?.location && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-gold-light shrink-0 mt-0.5" />
                    <span className="leading-snug">{site.location}</span>
                  </div>
                )}
                {site?.email && (
                  <div className="flex items-center gap-2.5">
                    <Mail className="w-4 h-4 text-gold-light shrink-0" />
                    <a
                      href={`mailto:${site.email}`}
                      className="hover:text-white transition-colors break-all"
                    >
                      {site.email}
                    </a>
                  </div>
                )}
                <Link
                  href="/contact"
                  className="inline-block mt-1 text-xs font-semibold text-gold-light hover:text-white underline underline-offset-4 transition-colors"
                >
                  Send an Inquiry
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Legal Bar */}
      <div className="border-t border-white/10 bg-black/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ivory/55">
          <span>
            &copy; {new Date().getFullYear()} {storeName}. All rights reserved.
          </span>
          {site?.fssai_license && (
            <span className="tracking-wide">
              FSSAI Reg. No: {site.fssai_license}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
