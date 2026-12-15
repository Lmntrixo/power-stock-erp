// ============================================================================
// src/api/client.js
// Client HTTP central de PowerStock
// - Timeout 15s (réseau camerounais instable)
// - isNetworkError attaché aux erreurs réseau (pour le mode offline)
// - apiFetchCached : network-first + repli cache IndexedDB
// ============================================================================

import { cacheGet, cacheSet } from "../offline/db";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const DEFAULT_TIMEOUT = 15000;

export async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem("access_token");
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(options.body && !isFormData ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const { timeout, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout || DEFAULT_TIMEOUT);

  let response;
  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      const timeoutErr = new Error(
        "Le serveur ne répond pas (timeout). Vérifiez votre connexion.",
        { cause: err }
      );
      timeoutErr.isNetworkError = true;
      throw timeoutErr;
    }
    const networkErr = new Error(
      "Hors-ligne. Vérifiez votre connexion internet puis réessayez.",
      { cause: err }
    );
    networkErr.isNetworkError = true;
    throw networkErr;
  }
  clearTimeout(timer);

  // 401 → session expirée (sauf sur /auth/login)
  if (response.status === 401 && endpoint !== "/auth/login") {
    localStorage.removeItem("access_token");
    localStorage.removeItem("active_shop_id");
    window.dispatchEvent(new Event("auth:expired"));
    throw new Error("Session expirée. Veuillez vous reconnecter.");
  }

  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    let message = `Erreur serveur (${response.status})`;
    if (data?.detail) {
      message = Array.isArray(data.detail)
        ? data.detail.map((err) => err.msg).join(", ")
        : data.detail;
    }
    const error = new Error(message);
    error.status = response.status; // pour AuthContext (403)
    throw error;
  }

  return data;
}

/**
 * Network-first avec repli sur le cache IndexedDB.
 * - Si l'API répond : met à jour le cache et retourne les données fraîches.
 * - Si coupure réseau : retourne le cache s'il existe.
 */
export async function apiFetchCached(endpoint, cacheKey, options = {}) {
  try {
    const data = await apiFetch(endpoint, options);
    await cacheSet(cacheKey, data);
    return { data, fromCache: false };
  } catch (err) {
    if (err.isNetworkError || !navigator.onLine) {
      const cached = await cacheGet(cacheKey);
      // ✅ undefined = jamais caché → on throw
      // ✅ null, [], {} = valeur légitime cachée → on retourne
      if (cached !== undefined) {
        return { data: cached, fromCache: true };
      }
    }
    throw err;
  }
}

export function isOffline() {
  return !navigator.onLine;
}