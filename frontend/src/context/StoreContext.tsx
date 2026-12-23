"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError, redirectToGoogleLogin } from "@/lib/api";
import type { AuthUser, CartItem, Category, Product, SiteConfig, UserProfile } from "@/types/store";

export interface ToastMessage {
  id: string;
  text: string;
  isError?: boolean;
}

export interface AuthPromptState {
  title: string;
  subtitle: string;
  nextPath: string;
}

interface PendingCartAction {
  variantId: number;
  quantity: number;
  isBuyNow: boolean;
  ts: number;
}

const PENDING_CART_KEY = "lathriya_pending_cart";

interface StoreContextValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  site: SiteConfig | null;
  authenticated: boolean;
  authLoading: boolean;
  cartItems: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  toasts: ToastMessage[];
  authPrompt: AuthPromptState | null;
  dismissAuthPrompt: () => void;
  showToast: (text: string, isError?: boolean) => void;
  dismissToast: (id: string) => void;
  refreshAuth: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addToCart: (
    variantId: number,
    quantity?: number,
    isBuyNow?: boolean
  ) => Promise<{ ok: boolean; remainingStock?: number }>;
  updateCartQty: (variantId: number, quantity: number) => Promise<void>;
  removeCartItem: (variantId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  logout: () => Promise<void>;
  startGoogleLogin: (nextPath?: string) => void;
  getHomeData: () => Promise<{ products: Product[]; categories: Category[] }>;
  getProductsData: () => Promise<{ products: Product[]; categories: Category[] }>;
  invalidateCatalog: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [site, setSite] = useState<SiteConfig | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [cartSubtotal, setCartSubtotal] = useState(0);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [authPrompt, setAuthPrompt] = useState<AuthPromptState | null>(null);
  const homeCacheRef = useRef<{ products: Product[]; categories: Category[] } | null>(null);
  const productsCacheRef = useRef<{ products: Product[]; categories: Category[] } | null>(null);

  const dismissAuthPrompt = useCallback(() => setAuthPrompt(null), []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, isError = false) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, text, isError }]);
      setTimeout(() => {
        dismissToast(id);
      }, 3200);
    },
    [dismissToast]
  );

  const refreshCart = useCallback(async () => {
    try {
      const data = await apiFetch<{
        items: CartItem[];
        subtotal: number;
        cart_count: number;
      }>("/api/cart/");
      setCartItems(data.items || []);
      setCartSubtotal(data.subtotal || 0);
      setCartCount(data.cart_count || 0);
    } catch {
      setCartItems([]);
      setCartSubtotal(0);
      setCartCount(0);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiFetch<{
        authenticated: boolean;
        user: AuthUser | null;
        profile: UserProfile | null;
        site?: SiteConfig;
        cart_count: number;
      }>("/api/auth/me/");
      if (data.site) setSite(data.site);
      setAuthenticated(Boolean(data.authenticated));
      setUser(data.user);
      setProfile(data.profile);
      setCartCount(data.cart_count || 0);

      if (data.authenticated) {
        // Automatically resume any pending Add-to-Cart / Buy-Now action saved before login
        if (typeof window !== "undefined") {
          const raw = sessionStorage.getItem(PENDING_CART_KEY);
          if (raw) {
            sessionStorage.removeItem(PENDING_CART_KEY);
            try {
              const pending: PendingCartAction = JSON.parse(raw);
              if (Date.now() - pending.ts < 10 * 60 * 1000) {
                const res = await apiFetch<{
                  success: boolean;
                  cart_count: number;
                }>("/api/cart/add/", {
                  method: "POST",
                  body: JSON.stringify({
                    variant_id: pending.variantId,
                    quantity: pending.quantity,
                    is_buy_now: pending.isBuyNow,
                  }),
                });
                setCartCount(res.cart_count);
                if (pending.isBuyNow) {
                  await refreshCart();
                  router.push("/checkout");
                  return;
                }
                showToast("Your selected spice has been added to your cart.");
              }
            } catch {
              // Ignore expired or invalid pending action
            }
          }
        }
        await refreshCart();
      } else {
        setCartItems([]);
        setCartSubtotal(0);
      }
    } catch {
      setAuthenticated(false);
      setUser(null);
      setProfile(null);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshCart, router, showToast]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const addToCart = useCallback(
    async (variantId: number, quantity = 1, isBuyNow = false) => {
      try {
        const res = await apiFetch<{
          success: boolean;
          cart_count: number;
          remaining_stock: number;
        }>("/api/cart/add/", {
          method: "POST",
          body: JSON.stringify({
            variant_id: variantId,
            quantity,
            is_buy_now: isBuyNow,
          }),
        });
        setCartCount(res.cart_count);
        await refreshCart();
        if (!isBuyNow) {
          showToast("Added to your spice basket.");
        }
        return { ok: true, remainingStock: res.remaining_stock };
      } catch (err) {
        const apiErr = err as ApiError;
        if (apiErr.loginRequired) {
          if (typeof window !== "undefined") {
            const payload: PendingCartAction = {
              variantId,
              quantity,
              isBuyNow,
              ts: Date.now(),
            };
            sessionStorage.setItem(PENDING_CART_KEY, JSON.stringify(payload));
          }
          const currentPath =
            typeof window !== "undefined" ? window.location.pathname : "/shop";
          setAuthPrompt({
            title: isBuyNow
              ? "Sign in to complete your order"
              : "Sign in to save your cart",
            subtitle:
              "Your selected spice will be reserved and added to your cart automatically right after you sign in with Google.",
            nextPath: isBuyNow ? "/checkout" : currentPath,
          });
          return { ok: false };
        }
        showToast(apiErr.message || "Could not add item to cart.", true);
        return { ok: false };
      }
    },
    [refreshCart, showToast]
  );

  const updateCartQty = useCallback(
    async (variantId: number, quantity: number) => {
      try {
        const res = await apiFetch<{
          success: boolean;
          subtotal: number;
          cart_count: number;
        }>("/api/cart/update/", {
          method: "POST",
          body: JSON.stringify({ variant_id: variantId, quantity }),
        });
        setCartSubtotal(res.subtotal);
        setCartCount(res.cart_count);
        await refreshCart();
      } catch (err) {
        const apiErr = err as ApiError;
        showToast(apiErr.message || "Could not update quantity.", true);
      }
    },
    [refreshCart, showToast]
  );

  const removeCartItem = useCallback(
    async (variantId: number) => {
      try {
        const res = await apiFetch<{
          success: boolean;
          subtotal: number;
          cart_count: number;
        }>("/api/cart/remove/", {
          method: "POST",
          body: JSON.stringify({ variant_id: variantId }),
        });
        setCartSubtotal(res.subtotal);
        setCartCount(res.cart_count);
        await refreshCart();
        showToast("Item removed from cart.");
      } catch (err) {
        const apiErr = err as ApiError;
        showToast(apiErr.message || "Could not remove item.", true);
      }
    },
    [refreshCart, showToast]
  );

  const clearCart = useCallback(async () => {
    try {
      await apiFetch<{ success: boolean }>("/api/cart/clear/", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setCartItems([]);
      setCartSubtotal(0);
      setCartCount(0);
      showToast("Cart cleared and reserved stock released.");
    } catch (err) {
      const apiErr = err as ApiError;
      showToast(apiErr.message || "Could not clear cart.", true);
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    await apiFetch("/api/auth/logout/", { method: "POST", body: JSON.stringify({}) });
    setAuthenticated(false);
    setUser(null);
    setProfile(null);
    setCartItems([]);
    setCartCount(0);
    setCartSubtotal(0);
    showToast("Signed out safely.");
  }, [showToast]);

  const startGoogleLogin = useCallback(
    (nextPath?: string) => {
      redirectToGoogleLogin(nextPath, site?.google_login_path);
    },
    [site?.google_login_path]
  );

  const getHomeData = useCallback(async () => {
    if (homeCacheRef.current) return homeCacheRef.current;
    const data = await apiFetch<{ products: Product[]; categories: Category[] }>("/api/home/");
    homeCacheRef.current = data;
    return data;
  }, []);

  const getProductsData = useCallback(async () => {
    if (productsCacheRef.current) return productsCacheRef.current;
    const data = await apiFetch<{ products: Product[]; categories: Category[] }>("/api/products/");
    productsCacheRef.current = data;
    return data;
  }, []);

  const invalidateCatalog = useCallback(() => {
    homeCacheRef.current = null;
    productsCacheRef.current = null;
  }, []);

  return (
    <StoreContext.Provider
      value={{
        user,
        profile,
        site,
        authenticated,
        authLoading,
        cartItems,
        cartCount,
        cartSubtotal,
        toasts,
        authPrompt,
        dismissAuthPrompt,
        showToast,
        dismissToast,
        refreshAuth,
        refreshCart,
        addToCart,
        updateCartQty,
        removeCartItem,
        clearCart,
        logout,
        startGoogleLogin,
        getHomeData,
        getProductsData,
        invalidateCatalog,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
