"use client";

import React, { useState } from "react";
import { Send, Mail, MapPin } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useStore } from "@/context/StoreContext";

export default function ContactPage() {
  const { site, showToast } = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        "/api/contact/",
        {
          method: "POST",
          body: JSON.stringify({ name, email, phone, message }),
        }
      );
      showToast(res.message || "Message sent!");
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Could not send message.", true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid md:grid-cols-12 gap-10">
      <div className="md:col-span-5 space-y-5">
        <span className="text-xs font-bold uppercase tracking-widest text-gold">
          Get in Touch
        </span>
        <h1 className="font-display text-4xl font-bold text-ink">
          Contact Lathriya Spices
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed">
          Questions about bulk orders, wholesale partnerships, or your shipment?
          Send us a message and our team will respond promptly.
        </p>
        <div className="space-y-3 pt-2 text-sm text-stone-700">
          {site?.email && (
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-forest" />
              <span>{site.email}</span>
            </div>
          )}
          {site?.location && (
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-forest" />
              <span>{site.location}</span>
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="md:col-span-7 bg-white rounded-3xl border border-stone-200/80 p-6 sm:p-8 shadow-xs space-y-4"
      >
        <div>
          <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
            Your Name *
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
              Email *
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
              Phone
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-bold uppercase text-stone-500 block mb-1">
            Message *
          </label>
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={sending}
          className="w-full py-3.5 rounded-full bg-forest hover:bg-forest-light text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
        >
          <Send className="w-4 h-4" />
          {sending ? "Sending..." : "Send Message"}
        </button>
      </form>
    </div>
  );
}
