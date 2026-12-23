"use client";

import React from "react";
import { X, Lock, ArrowRight } from "lucide-react";
import { useStore } from "@/context/StoreContext";

export function AuthPromptModal() {
  const { authPrompt, dismissAuthPrompt, startGoogleLogin } = useStore();

  if (!authPrompt) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={dismissAuthPrompt}
      />
      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl border border-stone-200 shadow-2xl p-7 page-enter">
        <button
          type="button"
          onClick={dismissAuthPrompt}
          className="absolute top-5 right-5 p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-11 h-11 rounded-2xl bg-ivory border border-stone-200 flex items-center justify-center text-forest mb-4">
          <Lock className="w-5 h-5" />
        </div>

        <h2 className="font-display text-2xl font-bold text-ink">
          {authPrompt.title}
        </h2>
        <p className="text-sm text-stone-600 mt-2 leading-relaxed">
          {authPrompt.subtitle}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => startGoogleLogin(authPrompt.nextPath)}
            className="w-full py-3.5 px-5 rounded-xl bg-forest hover:bg-forest-light text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            Continue with Google <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={dismissAuthPrompt}
            className="w-full py-2.5 px-5 rounded-xl text-xs font-semibold text-stone-500 hover:text-ink hover:bg-stone-100 transition-colors"
          >
            Continue Browsing
          </button>
        </div>
      </div>
    </div>
  );
}
