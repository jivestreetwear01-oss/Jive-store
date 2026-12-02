'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, TOKEN_KEY } from '@/lib/api';
import type { CartItem, User } from '@/lib/types';
import { itemKey } from '@/lib/utils';
import { lineMax, unitPrice, wholesaleQtyOf } from '@/lib/wholesale';

const CART_KEY = 'jive_cart';
const WISH_KEY = 'jive_wishlist';

type Toast = { id: number; message: string; type: 'success' | 'error' };

interface Store {
  user: User | null;
  authReady: boolean;
  login: (token: string, user: User) => Promise<void>;
  logout: () => void;
  setUser: (u: User) => void;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  wholesaleQty: number;
  addToCart: (item: CartItem) => void;
  updateQty: (key: string, qty: number) => void;
  removeItem: (key: string) => void;
  setCart: (items: CartItem[]) => void;
  clearCart: () => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  wishlist: string[];
  toggleWishlist: (id: string) => void;
  toast: (message: string, type?: 'success' | 'error') => void;
}

const Ctx = createContext<Store | null>(null);

export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside <StoreProvider>');
  return s;
};

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked — cart still works for this visit */
  }
};

const toRaw = (items: CartItem[]) => items.map((i) => ({ productId: i.productId, size: i.size, color: i.color, qty: i.qty }));

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cart, setCartState] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [hydrated, setHydrated] = useState(false); // state (not a ref) so persistence never runs before the stored cart is loaded
  const synced = useRef(false); // true once the server copy has been merged after sign-in
  const toastId = useRef(0);

  const toast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  // Merge this device's cart and wishlist with the account's saved copies.
  const syncWithServer = useCallback(async () => {
    const localCart = read<CartItem[]>(CART_KEY, []);
    const localWish = read<string[]>(WISH_KEY, []);
    try {
      const [serverCart, serverWish] = await Promise.all([api('/cart'), api('/cart/wishlist')]);
      const merged = new Map<string, any>();
      for (const i of serverCart.items as CartItem[]) merged.set(itemKey(i), i);
      for (const i of localCart) merged.set(itemKey(i), i);
      const saved = await api('/cart', { method: 'PUT', body: { items: toRaw([...merged.values()]) } });
      setCartState(saved.items);
      const ids = [...new Set([...(serverWish.ids as string[]), ...localWish])];
      if (ids.length !== serverWish.ids.length) await api('/cart/wishlist', { method: 'PUT', body: { ids } });
      setWishlist(ids);
    } catch {
      /* keep the local copies; they sync on the next change */
    }
    synced.current = true;
  }, []);

  const logout = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    synced.current = false;
    setUserState(null);
    setCartState([]);
    setWishlist([]);
  }, []);

  // First load: restore local state, then validate the stored session.
  useEffect(() => {
    setCartState(read<CartItem[]>(CART_KEY, []));
    setWishlist(read<string[]>(WISH_KEY, []));
    setHydrated(true);
    (async () => {
      if (window.localStorage.getItem(TOKEN_KEY)) {
        try {
          const { user: u } = await api('/auth/me');
          setUserState(u);
          await syncWithServer();
        } catch (err: any) {
          if (err?.status === 401) window.localStorage.removeItem(TOKEN_KEY);
        }
      }
      setAuthReady(true);
    })();
    const onUnauth = () => logout();
    window.addEventListener('jive:unauth', onUnauth);
    return () => window.removeEventListener('jive:unauth', onUnauth);
  }, [logout, syncWithServer]);

  // Persist locally on every change; push to the account (debounced) when signed in.
  useEffect(() => {
    if (!hydrated) return;
    write(CART_KEY, cart);
    if (!user || !synced.current) return;
    const t = setTimeout(() => api('/cart', { method: 'PUT', body: { items: toRaw(cart) } }).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [cart, user, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    write(WISH_KEY, wishlist);
    if (!user || !synced.current) return;
    const t = setTimeout(() => api('/cart/wishlist', { method: 'PUT', body: { ids: wishlist } }).catch(() => {}), 500);
    return () => clearTimeout(t);
  }, [wishlist, user, hydrated]);

  const login = useCallback(
    async (token: string, u: User) => {
      window.localStorage.setItem(TOKEN_KEY, token);
      setUserState(u);
      await syncWithServer();
    },
    [syncWithServer]
  );

  const addToCart = useCallback(
    (item: CartItem) => {
      setCartState((prev) => {
        const key = itemKey(item);
        const existing = prev.find((i) => itemKey(i) === key);
        const max = lineMax(item);
        if (existing) return prev.map((i) => (itemKey(i) === key ? { ...i, ...item, qty: Math.min(max, i.qty + item.qty) } : i));
        return [...prev, { ...item, qty: Math.min(max, item.qty) }];
      });
      setCartOpen(true);
    },
    []
  );

  const updateQty = useCallback((key: string, qty: number) => {
    setCartState((prev) => prev.map((i) => (itemKey(i) === key ? { ...i, qty: Math.max(1, Math.min(qty, lineMax(i))) } : i)));
  }, []);

  const removeItem = useCallback((key: string) => setCartState((prev) => prev.filter((i) => itemKey(i) !== key)), []);
  const clearCart = useCallback(() => setCartState([]), []);

  const toggleWishlist = useCallback(
    (id: string) => {
      const has = wishlist.includes(id);
      setWishlist(has ? wishlist.filter((x) => x !== id) : [...wishlist, id]);
      toast(has ? 'Removed from wishlist' : 'Saved to wishlist');
    },
    [wishlist, toast]
  );

  const value = useMemo<Store>(
    () => ({
      user,
      authReady,
      login,
      logout,
      setUser: setUserState,
      cart,
      cartCount: cart.reduce((n, i) => n + i.qty, 0),
      // Wholesale lines are priced on the cart's combined wholesale quantity (bulk tiers).
      cartSubtotal: cart.reduce((n, i) => n + unitPrice(i, wholesaleQtyOf(cart)) * i.qty, 0),
      wholesaleQty: wholesaleQtyOf(cart),
      addToCart,
      updateQty,
      removeItem,
      setCart: setCartState,
      clearCart,
      cartOpen,
      setCartOpen,
      wishlist,
      toggleWishlist,
      toast,
    }),
    [user, authReady, login, logout, cart, addToCart, updateQty, removeItem, clearCart, cartOpen, wishlist, toggleWishlist, toast]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className={`pointer-events-auto max-w-md px-5 py-3 text-[13px] font-medium shadow-lg ${t.type === 'error' ? 'bg-red-700 text-white' : 'bg-ink text-white'}`}
            >
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
