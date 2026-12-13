import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Truck,
  FileText,
  Users,
  Receipt,
  Wallet,
  History,
  Sliders,
  Store,
  UserCog,
  Clock,
  User,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

// Navigation complète sur ordinateur (filtrée selon le rôle)
const DESKTOP_NAV = [
  { to: "/", label: "Accueil", icon: LayoutDashboard },
  { to: "/caisse", label: "Caisse", icon: ShoppingCart },
  { to: "/ventes", label: "Ventes", icon: Receipt },
  { to: "/proformas", label: "Devis", icon: FileText },
  { to: "/catalogue", label: "Stock", icon: Package },
  { to: "/mouvements", label: "Mouvements", icon: History, roles: ["owner", "manager", "cashier"] },
  { to: "/achats", label: "Achats", icon: Truck, roles: ["owner", "manager"] },
  { to: "/fournisseurs", label: "Fournisseurs", icon: Users, roles: ["owner", "manager"] },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/depenses", label: "Dépenses", icon: Wallet, roles: ["owner", "manager"] },
  { to: "/boutiques", label: "Boutiques", icon: Store, roles: ["owner"] },
  { to: "/equipe", label: "Équipe", icon: UserCog, roles: ["owner", "manager"] },
  { to: "/parametres", label: "Paramètres", icon: Sliders, roles: ["owner"] },
  { to: "/audit", label: "Audit & Contrôle", icon: "🛡️", roles: ["owner", "manager"] },
];

export default function MobileLayout() {
  const { user, shops, activeShopId, setActiveShopId, logout } = useAuth();
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [now, setNow] = useState(() => new Date());
  const [alertCount, setAlertCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Barre fixe du bas sur mobile (5 accès directs essentiels)
  // Pour un caissier, "Achats" est remplacé par "Ventes" pour éviter les écrans bloqués
  const mobileNav = [
    { to: "/", label: "Accueil", icon: LayoutDashboard },
    { to: "/caisse", label: "Caisse", icon: ShoppingCart },
    { to: "/catalogue", label: "Stock", icon: Package },
    user?.role === "cashier"
      ? { to: "/ventes", label: "Ventes", icon: Receipt }
      : { to: "/achats", label: "Achats", icon: Truck },
    { to: "/proformas", label: "Devis", icon: FileText },
  ];

  // Suivi de la connexion internet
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

  // Mise à jour de l'heure toutes les 30 secondes
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Chargement du nombre d'alertes stock pour la boutique active
  useEffect(() => {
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
    return () => {
      cancelled = true;
    };
  }, [activeShopId]);

  const displayedAlertCount = activeShopId ? alertCount : 0;

  // Filtrage des liens selon le rôle de l'utilisateur connecté
  const visibleDesktopNav = DESKTOP_NAV.filter(
    (item) => !item.roles || item.roles.includes(user?.role)
  );

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#11201B] flex flex-col">
      {/* En-tête supérieur (Mobile + Desktop) */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* Identité PowerStock visible sur ordinateur */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#00875A] text-white">
              <Package className="w-4 h-4" strokeWidth={2} />
            </span>
            <span className="font-display font-bold text-[#00875A] text-base tracking-tight">
              PowerStock
            </span>
          </div>

          <span className="hidden md:inline text-slate-300">|</span>

          {/* Sélecteur de boutique active */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden md:inline text-xs font-medium text-slate-500">
              Boutique :
            </span>
            {shops.length > 0 ? (
              <select
                value={activeShopId}
                onChange={(e) => setActiveShopId(e.target.value)}
                aria-label="Boutique active"
                className="w-full max-w-[210px] text-sm font-semibold text-[#11201B] bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 truncate focus:outline-none focus:ring-2 focus:ring-[#00875A]"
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

        {/* Droite du header : heure, statut réseau, utilisateur et déconnexion */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-slate-600 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
          </span>

          {/* Pastille de statut réseau */}
          <span
            title={isOnline ? "En ligne" : "Hors-ligne"}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isOnline ? "bg-[#00875A]" : "bg-[#8A4B08]"
              }`}
            />
            <span className="hidden sm:inline">
              {isOnline ? "En ligne" : "Hors-ligne"}
            </span>
          </span>

          {/* Badge utilisateur */}
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#11201B] bg-slate-100 px-2.5 py-1 rounded-full">
            <User className="w-3.5 h-3.5 text-[#00875A]" strokeWidth={1.75} />
            {user?.name} ({user?.role})
          </span>

          {/* Bouton Quitter (ordinateur) */}
          <button
            type="button"
            onClick={logout}
            className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#B42318] hover:bg-red-100 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 transition"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            Quitter
          </button>

          {/* Bouton menu tiroir (mobile) */}
          {user && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-[#11201B] hover:bg-slate-100"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-6 h-6" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </header>

      {/* Corps principal : Sidebar gauche (PC) + Contenu de page */}
      <div className="flex flex-1">
        <aside className="hidden md:flex md:flex-col md:w-56 bg-white border-r border-slate-200 p-3 gap-1 shrink-0">
          {visibleDesktopNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-[#00875A]/10 text-[#00875A] font-semibold"
                      : "text-slate-600 hover:bg-slate-100 hover:text-[#11201B]"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-[#00875A]" : "text-slate-500"
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="flex-1">{item.label}</span>
                    {item.to === "/catalogue" && displayedAlertCount > 0 && (
                      <span className="ml-auto bg-red-100 text-[#B42318] text-xs font-semibold px-1.5 py-0.5 rounded-full tabular-nums">
                        {displayedAlertCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </aside>

        {/* Contenu de la page active */}
        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Barre de navigation fixe en bas (Mobile uniquement) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 grid grid-cols-5 z-20">
        {mobileNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center py-2 text-[11px] font-medium transition ${
                  isActive
                    ? "text-[#00875A] border-t-2 border-[#00875A] bg-[#00875A]/5 font-semibold"
                    : "text-slate-500 hover:text-[#11201B]"
                }`
              }
            >
              <Icon className="w-5 h-5 mb-1" strokeWidth={1.75} />
              <span>{item.label}</span>
              {/* Pastille alerte stock sur l'onglet Stock */}
              {item.to === "/catalogue" && displayedAlertCount > 0 && (
                <span className="absolute top-1.5 right-3 bg-[#B42318] text-white text-[10px] font-bold px-1 rounded-full leading-4 tabular-nums">
                  {displayedAlertCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Tiroir de navigation complet sur mobile */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Fond sombre cliquable pour fermer */}
          <div
            className="flex-1 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />

          <aside className="w-72 bg-white shadow-xl flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#00875A] text-white">
                  <Package className="w-4 h-4" strokeWidth={2} />
                </span>
                <span className="font-display font-bold text-[#00875A] text-base">
                  PowerStock
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Fermer le menu"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleDesktopNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                        isActive
                          ? "bg-[#00875A]/10 text-[#00875A] font-semibold"
                          : "text-slate-600 hover:bg-slate-100"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? "text-[#00875A]" : "text-slate-500"
                          }`}
                          strokeWidth={1.75}
                        />
                        <span className="flex-1">{item.label}</span>
                        {item.to === "/catalogue" && displayedAlertCount > 0 && (
                          <span className="bg-red-100 text-[#B42318] text-xs font-semibold px-1.5 py-0.5 rounded-full tabular-nums">
                            {displayedAlertCount}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>

            <div className="p-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center gap-2 text-xs text-slate-600 px-1">
                <User className="w-4 h-4 text-[#00875A]" strokeWidth={1.75} />
                <span className="font-medium text-[#11201B]">{user?.name}</span>
                <span className="text-slate-400">({user?.role})</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-red-50 text-[#B42318] text-sm font-medium border border-red-200 hover:bg-red-100 transition"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.75} />
                Se déconnecter
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}