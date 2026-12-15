import { useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import { AuthContext } from "./useAuth";
import { clearAllLocalData } from "../offline/db";

const SESSION_CACHE_KEY = "powerstock_session_cache";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [enterprise, setEnterprise] = useState(null);
  const [shops, setShops] = useState([]);
  const [activeShopId, setActiveShopIdState] = useState(
    () => localStorage.getItem("active_shop_id") || ""
  );
  const [loading, setLoading] = useState(
    () => Boolean(localStorage.getItem("access_token"))
  );
  const [accountBlockedMessage, setAccountBlockedMessage] = useState(null);

  async function fetchSessionData() {
    const me = await apiFetch("/users/me");
    const ent = await apiFetch("/entreprises/me");
    const userShops =
      me.role === "owner"
        ? await apiFetch("/shops")
        : await apiFetch(`/users/${me.id}/shops`);
    return { me, ent, userShops };
  }

  // ✅ Persistance de la session pour le mode hors-ligne
  function saveSessionCache(me, ent, userShops) {
    try {
      localStorage.setItem(
        SESSION_CACHE_KEY,
        JSON.stringify({ user: me, enterprise: ent, shops: userShops })
      );
    } catch {
      /* localStorage plein ou indisponible */
    }
  }

  function loadSessionCache() {
    try {
      const raw = localStorage.getItem(SESSION_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.user || !parsed?.enterprise || !Array.isArray(parsed.shops)) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function applySession(me, ent, userShops) {
    setAccountBlockedMessage(null);
    setUser(me);
    setEnterprise(ent);
    setShops(userShops);

    if (userShops.length > 0) {
      const savedId = localStorage.getItem("active_shop_id");
      const exists = userShops.some((shop) => shop.id === savedId);
      const chosenId = exists ? savedId : userShops[0].id;
      setActiveShopIdState(chosenId);
      localStorage.setItem("active_shop_id", chosenId);
    } else {
      setActiveShopIdState("");
      localStorage.removeItem("active_shop_id");
    }

    // ✅ On sauvegarde pour pouvoir restaurer au prochain reload offline
    saveSessionCache(me, ent, userShops);
  }

  function clearSession() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("active_shop_id");
    localStorage.removeItem(SESSION_CACHE_KEY);
    setUser(null);
    setEnterprise(null);
    setShops([]);
    setActiveShopIdState("");
    setAccountBlockedMessage(null);
    clearAllLocalData().catch(() => {});
  }

  function handleSessionError(err) {
    // ✅ 1. Erreur réseau / hors-ligne → NE PAS déconnecter
    if (err?.isNetworkError || !navigator.onLine) {
      const cached = loadSessionCache();
      if (cached) {
        // Restaure la session depuis le cache local
        applySession(cached.user, cached.enterprise, cached.shops);
      }
      // Pas de cache → l'utilisateur doit se connecter en ligne au moins une fois
      return;
    }

    // ✅ 2. 403 → compte en attente ou suspendu
    if (err?.status === 403) {
      setUser(null);
      setEnterprise(null);
      setAccountBlockedMessage(
        err.message || "Votre compte est en cours de validation, nous vous contacterons."
      );
      return;
    }

    // ✅ 3. 401 ou autre → session réellement expirée/invalide
    clearSession();
  }

  async function reloadSession() {
    const token = localStorage.getItem("access_token");
    if (!token) {
      clearSession();
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { me, ent, userShops } = await fetchSessionData();
      applySession(me, ent, userShops);
    } catch (err) {
      handleSessionError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    let cancelled = false;

    async function init() {
      try {
        const { me, ent, userShops } = await fetchSessionData();
        if (!cancelled) applySession(me, ent, userShops);
      } catch (err) {
        if (!cancelled) handleSessionError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => clearSession();
    window.addEventListener("auth:expired", handleAuthExpired);
    return () => window.removeEventListener("auth:expired", handleAuthExpired);
  }, []);

  async function login(phone, password) {
    const data = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phone, password }),
    });
    localStorage.setItem("access_token", data.access_token);
    await reloadSession();
  }

  function logout() {
    clearSession();
  }

  function setActiveShopId(shopId) {
    setActiveShopIdState(shopId);
    localStorage.setItem("active_shop_id", shopId);
  }

  const activeShop = shops.find((shop) => shop.id === activeShopId) || null;

  const value = {
    user,
    enterprise,
    shops,
    activeShop,
    activeShopId,
    setActiveShopId,
    loading,
    isAuthenticated: Boolean(user),
    accountBlockedMessage,
    login,
    logout,
    reloadSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}