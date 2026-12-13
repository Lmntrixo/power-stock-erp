const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const DEFAULT_TIMEOUT = 15000; // 15 secondes (réseau camerounais instable)
export async function apiFetch(endpoint, options = {}) {
    const token = localStorage.getItem("access_token");
    const isFormData = options.body instanceof FormData;
    const headers = {
        ...(options.body && !isFormData ? { "Content-Type": "application/json" } : {}),
        ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        ...options.headers,
    };

    //const response = await fetch(`${API_URL}${endpoint}`, {
     //   ...options,
     //   headers,
    //});
    const { timeout, ...fetchOptions } = options;   // timeout n'est pas une option fetch valide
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
            throw new Error("Le serveur ne répond pas (timeout). Vérifiez votre connexion.", { cause: err });
        }
        throw new Error("Hors-ligne. Vérifiez votre connexion internet puis réessayez.", { cause: err });
    }
    clearTimeout(timer);
    
    // 401 → session expirée (sauf sur /auth/login où c'est juste un mauvais mot de passe)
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

       // On attache le code HTTP sur l'erreur pour permettre à AuthContext de détecter un 403
        const error = new Error(message);
        error.status = response.status;
        throw error;
    }

    return data;
}