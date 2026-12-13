import { useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import { AuthContext } from "./useAuth";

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
  // Message affiché si le compte est en attente de validation ou suspendu (HTTP 403)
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

  function applySession(me, ent, userShops) {
    setAccountBlockedMessage(null); // Réinitialise le blocage si l'entreprise vient d'être activée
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
  }

  function clearSession() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("active_shop_id");
    setUser(null);
    setEnterprise(null);
    setShops([]);
    setActiveShopIdState("");
    setAccountBlockedMessage(null);
  }

  // Gère proprement un 403 sans déconnecter l'utilisateur en boucle
  function handleSessionError(err) {
    if (err?.status === 403) {
      setUser(null);
      setEnterprise(null);
      setAccountBlockedMessage(
        err.message || "Votre compte est en cours de validation, nous vous contacterons."
      );
    } else {
      clearSession();
    }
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
    accountBlockedMessage, // Exposé pour afficher l'écran d'attente dans App.jsx
    login,
    logout,
    reloadSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}