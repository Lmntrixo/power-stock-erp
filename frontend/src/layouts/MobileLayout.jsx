import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import {apiFetch} from "../api/client";

const MOBILE_NAV = [
  { to: "/", label: "Dashboard", icon: "📊" },
  { to: "/caisse", label: "Caisse", icon: "🛒" },
  { to: "/catalogue", label: "Stock", icon: "📦" },
  { to: "/fournisseurs", label: "Fourn.", icon: "🚚" },  // ← AJOUTER
  { to: "/proformas", label: "Proformas", icon: "📄" },
];

const DESKTOP_NAV = [
  { to: "/", label: "Dashboard", icon: "📊" },
  { to: "/boutiques", label: "Mes Boutiques", icon: "🏪", roles: ["owner"] },
  { to: "/caisse", label: "Caisse (POS)", icon: "🛒" },
  { to: "/catalogue", label: "Produits / Stock", icon: "📦" },
  { to: "/mouvements", label: "Journal mouvements", icon: "📜", roles: ["owner", "manager", "cashier"] },
  { to: "/achats", label: "Achats / Fourn.", icon: "🚚", roles: ["owner", "manager"] },
  { to: "/fournisseurs", label: "Fournisseurs", icon: "🚚", roles: ["owner", "manager"] },
  { to: "/proformas", label: "Proformas", icon: "📄" },
  { to: "/clients", label: "Clients", icon: "👥" },
  { to: "/ventes", label: "Ventes", icon: "🧾" },
  { to: "/equipe", label: "Équipe / Boutiq.", icon: "⚙️", roles: ["owner", "manager"] },
  { to: "/parametres", label: "Paramètres", icon: "⚙️", roles: ["owner"] },
  { to: "/depenses", label: "Dépenses", icon: "💸", roles: ["owner", "manager"] },
];

export default function MobileLayout() {
  const { user, shops, activeShopId, setActiveShopId, logout } = useAuth();
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [now, setNow] = useState(() => new Date());           // ← AJOUTER
  const [alertCount, setAlertCount] = useState(0);            // ← AJOUTER
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false); // ← AJOUTER

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

      // Met à jour l'heure toutes les 30s pour l'affichage dans le header
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Récupère le nombre de produits en alerte à chaque changement de shop
  useEffect(() => {
    // CORRIGE : évite setAlertCount(0) synchrone dans useEffect (dérivé via displayedAlertCount)
    if (!activeShopId) return;
    let cancelled = false;
    async function loadAlerts() {
      try {
        const stock = await apiFetch(`/stock?shop_id=${activeShopId}`);
        if (!cancelled) {
          setAlertCount(stock.filter((s) => s.is_low_stock).length);
        }
      } catch {
        if (!cancelled) setAlertCount(0);
      }
    }
    loadAlerts();
    return () => { cancelled = true; };
  }, [activeShopId]);

  const displayedAlertCount = activeShopId ? alertCount : 0;

  // Filtre les liens Desktop selon le rôle de l'utilisateur
  const visibleDesktopNav = DESKTOP_NAV.filter(
    (item) => !item.roles || item.roles.includes(user?.role)
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Barre du haut (pleine largeur sur Mobile comme sur Desktop) */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* Logo visible uniquement sur Desktop (md et +) */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 text-white font-bold text-xs">
              POS
            </span>
            <span className="font-bold text-slate-900 text-sm">StockSaaS</span>
          </div>

          <span className="hidden md:inline text-slate-300">|</span>

          {/* Sélecteur de boutique */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden md:inline text-xs text-slate-500">
              Boutique :
            </span>
            {shops.length > 0 ? (
              <select
                value={activeShopId}
                onChange={(e) => setActiveShopId(e.target.value)}
                aria-label="Boutique active"
                // CORRIGE : classe Tailwind v4 valide max-w-[200px]
                className="w-full max-w-[200px] text-sm font-semibold text-slate-900 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 truncate focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {shops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shop.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm font-semibold text-slate-500">
                Aucune boutique
              </span>
            )}
          </div>
        </div>

        {/* Droite du header : statut réseau + nom utilisateur + Quitter */}
                <div className="flex items-center gap-3 shrink-0">
          {/* Heure */}
          <span className="hidden sm:flex items-center gap-1 text-xs font-medium text-slate-600">
            🕐 {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
          </span>

          {/* Statut sync (online/offline) */}
          <span
            title={isOnline ? "Synchronisé" : "Hors-ligne"}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isOnline ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span className="hidden sm:inline">
              {isOnline ? "Synchro OK" : "Hors-ligne"}
            </span>
          </span>

          {/* User */}
          <span className="hidden md:inline text-xs font-medium text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full">
            👤 {user?.name} ({user?.role})
          </span>

          {/* Quitter (desktop) */}
          <button
            type="button"
            onClick={logout}
            className="hidden md:inline text-xs font-medium text-red-600 hover:text-red-700 px-2.5 py-1 rounded border border-red-200 bg-red-50"
          >
            Quitter
          </button>

          {/* CORRIGE : menu hamburger accessible à tous les rôles (y compris cashier pour Clients/Ventes/Déconnexion) */}
          {user && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden text-slate-700 text-2xl leading-none"
              aria-label="Menu"
            >
              ☰
            </button>
          )}
        </div>
      </header>

      {/* Corps : Sidebar à gauche sur PC + Contenu principal à droite */}
      <div className="flex flex-1">
        {/* Sidebar Desktop */}
        <aside className="hidden md:flex md:flex-col md:w-56 bg-white border-r border-slate-200 p-3 gap-1 shrink-0">
          {visibleDesktopNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? "bg-emerald-50 text-emerald-700 font-semibold"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`
              }
            >
                            <span>{item.icon}</span>
              <span className="flex-1">{item.label}</span>
              {item.to === "/catalogue" && displayedAlertCount > 0 && (
                <span className="ml-auto bg-red-100 text-red-700 text-xs font-semibold px-1.5 py-0.5 rounded-full">
                  {displayedAlertCount}
                </span>
              )}
            </NavLink>
          ))}
        </aside>

        {/* Contenu de la page active */}
        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Barre fixe en bas : uniquement sur Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 grid grid-cols-5 z-20">
        {MOBILE_NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-2.5 text-xs font-medium transition ${
                isActive
                  ? "text-emerald-600 border-t-2 border-emerald-600 bg-emerald-50/40"
                  : "text-slate-500 hover:text-slate-800"
              }`
            }
          >
            <span className="text-base leading-none mb-1">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
              {/* === Drawer mobile === */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Overlay sombre */}
          <div
            className="flex-1 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Panneau */}
          <aside className="w-72 bg-white shadow-xl flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 text-white font-bold text-xs">
                  POS
                </span>
                <span className="font-bold text-slate-900 text-sm">StockSaaS</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="text-2xl text-slate-500 leading-none"
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleDesktopNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                      isActive
                        ? "bg-emerald-50 text-emerald-700 font-semibold"
                        : "text-slate-600 hover:bg-slate-100"
                    }`
                  }
                >
                  <span>{item.icon}</span>
                  <span className="flex-1">{item.label}</span>
                  {item.to === "/catalogue" && displayedAlertCount > 0 && (
                    <span className="bg-red-100 text-red-700 text-xs font-semibold px-1.5 py-0.5 rounded-full">
                      {displayedAlertCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>

            <div className="p-3 border-t border-slate-200">
              <div className="text-xs text-slate-600 mb-2">
                👤 {user?.name} <span className="text-slate-400">({user?.role})</span>
              </div>
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); logout(); }}
                className="w-full py-2 rounded-lg bg-red-50 text-red-700 text-sm font-medium border border-red-200"
              >
                Se déconnecter
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}