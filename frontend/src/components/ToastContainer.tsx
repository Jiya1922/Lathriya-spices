"use client";

import React from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";

export function ToastContainer() {
  const { toasts, dismissToast } = useStore();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3.5 shadow-xl border backdrop-blur-md transition-all ${
            toast.isError
              ? "bg-red-950/95 text-white border-red-800"
              : "bg-forest/95 text-white border-gold/40"
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="w-5 h-5 text-red-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-gold-light shrink-0" />
          )}
          <span className="text-sm font-medium flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="text-white/60 hover:text-white transition"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
