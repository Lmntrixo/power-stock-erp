import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function Dashboard() {
  const { user, activeShop, activeShopId, shops } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState("today");

  useEffect(() => {
    if (!activeShopId) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const [statsData, alertsData] = await Promise.all([
          //apiFetch(`/dashboard/stats?period=${period}`),
          apiFetch(`/dashboard/stats?period=${period}&shop_id=${activeShopId}`),
          apiFetch(`/stock-alerts?shop_id=${activeShopId}`),   // ← shop_id requis
        ]);
        if (!cancelled) {
          setStats(statsData);
          setAlerts(alertsData);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [period, activeShopId]);

  function formatXAF(n) {
    return Number(n || 0).toLocaleString("fr-FR") + " XAF";
  }

  const periodLabels = { today: "Aujourd'hui", week: "Cette semaine", month: "Ce mois" };

  if (!activeShopId) {
    return (
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
        Aucune boutique sélectionnée.
      </div>
    );
  }

  if (loading) return <div className="p-6 text-sm text-slate-500">Chargement...</div>;
  if (error) return <div className="p-4 text-sm text-red-700 bg-red-50 rounded">{error}</div>;

  return (
    <div className="space-y-4">
      {/* Bienvenue */}
      <div className="bg-gradient-to-r from-emerald-600 to-emerald-500 text-white rounded-xl p-5">
        <h1 className="text-lg font-bold">Bonjour, {user?.name} 👋</h1>
        <p className="text-sm text-emerald-50 mt-1">
          {activeShop ? `Boutique : ${activeShop.name}` : "Aucune boutique"}
          {shops.length > 1 && ` · ${shops.length} boutiques`}
        </p>
      </div>

      {/* Sélecteur période */}
      <div className="flex gap-2">
        {Object.entries(periodLabels).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setPeriod(key)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${
              period === key
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

            {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Chiffre d'affaires" value={formatXAF(stats?.revenue)} icon="💰" color="emerald" />
        <StatCard label="Dépenses" value={formatXAF(stats?.expenses)} icon="💸" color="red" />
        <StatCard label="Bénéfice Net" value={formatXAF(stats?.net_profit)} icon="📈" color="blue" />
        <StatCard label="Ventes" value={stats?.sales_count ?? 0} icon="🧾" color="slate" />
      </div>

      {/* Top produits + Alertes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Top produits */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="font-bold text-slate-900 text-sm mb-3">
            🏆 Top 5 produits ({periodLabels[period]})
          </h2>
          {stats?.top_products?.length > 0 ? (
            <div className="space-y-2">
              {stats.top_products.map((p, index) => (
                <div key={p.product_id} className="flex items-center gap-2 text-sm">
                  <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-900 truncate">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      {Number(p.total_qty).toLocaleString("fr-FR")} vendus
                    </div>
                  </div>
                  <div className="font-semibold text-slate-900 text-sm whitespace-nowrap">
                    {formatXAF(p.total_revenue)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400 py-4 text-center">Aucune vente sur cette période</p>
          )}
        </div>

        {/* Alertes stock */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-slate-900 text-sm">⚠️ Alertes stock</h2>
            {alerts.length > 0 && (
              <button
                onClick={() => navigate("/catalogue")}
                className="text-xs text-emerald-700 hover:underline"
              >
                Voir tout →
              </button>
            )}
          </div>
          {alerts.length > 0 ? (
            <div className="space-y-2">
              {alerts.slice(0, 5).map((a) => (
                <div key={a.product_id} className="flex items-center gap-2 text-sm">
                  <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-900 truncate">{a.name}</div>
                    <div className="text-xs text-slate-500">
                      Stock : {Number(a.quantity).toLocaleString("fr-FR")} (seuil :{" "}
                      {Number(a.alert_threshold).toLocaleString("fr-FR")})
                    </div>
                  </div>
                </div>
              ))}
              {alerts.length > 5 && (
                <p className="text-xs text-slate-400 text-center pt-2">
                  +{alerts.length - 5} autre(s) alerte(s)
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-400 py-4 text-center">Aucune alerte 🎉</p>
          )}
        </div>
      </div>

      {/* Actions rapides */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <button onClick={() => navigate("/caisse")} className="bg-emerald-600 text-white rounded-xl p-4 text-center hover:bg-emerald-700">
          <div className="text-2xl mb-1">🛒</div>
          <div className="text-xs font-medium">Nouvelle vente</div>
        </button>
        <button onClick={() => navigate("/catalogue/nouveau")} className="bg-white border border-slate-200 rounded-xl p-4 text-center hover:bg-slate-50">
          <div className="text-2xl mb-1">📦</div>
          <div className="text-xs font-medium">Nouveau produit</div>
        </button>
        <button onClick={() => navigate("/achats/nouveau")} className="bg-white border border-slate-200 rounded-xl p-4 text-center hover:bg-slate-50">
          <div className="text-2xl mb-1">🚚</div>
          <div className="text-xs font-medium">Nouvel achat</div>
        </button>
        <button onClick={() => navigate("/ventes")} className="bg-white border border-slate-200 rounded-xl p-4 text-center hover:bg-slate-50">
          <div className="text-2xl mb-1">🧾</div>
          <div className="text-xs font-medium">Historique ventes</div>
        </button>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon, color }) {
  const colors = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    blue: "bg-blue-50 text-blue-700 border-blue-200",
    red: "bg-red-50 text-red-700 border-red-200",
    slate: "bg-slate-50 text-slate-700 border-slate-200",
  };
  return (
    <div className={`rounded-xl border p-3 ${colors[color] || colors.slate}`}>
      <div className="text-xl mb-1">{icon}</div>
      <div className="text-xs opacity-80">{label}</div>
      <div className="text-base font-bold mt-0.5">{value}</div>
    </div>
  );
}