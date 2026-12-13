import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wallet,
  ArrowDownRight,
  TrendingUp,
  Receipt,
  Award,
  AlertTriangle,
  CheckCircle2,
  ShoppingCart,
  PackagePlus,
  Truck,
  ArrowRight,
} from "lucide-react";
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
          apiFetch(`/dashboard/stats?period=${period}&shop_id=${activeShopId}`),
          apiFetch(`/stock-alerts?shop_id=${activeShopId}`),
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
    return () => {
      cancelled = true;
    };
  }, [period, activeShopId]);

  function formatXAF(n) {
    return Number(n || 0).toLocaleString("fr-FR") + " XAF";
  }

  const periodLabels = {
    today: "Aujourd'hui",
    week: "Cette semaine",
    month: "Ce mois",
  };

  if (!activeShopId) {
    return (
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-[#8A4B08] text-sm">
        Aucune boutique sélectionnée.
      </div>
    );
  }

  if (loading) return <div className="p-6 text-sm text-slate-500">Chargement...</div>;
  if (error) {
    return (
      <div className="p-4 text-sm text-[#B42318] bg-red-50 border border-red-200 rounded-xl">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* En-tête de bienvenue sobre couleur Forêt */}
      <div className="bg-[#00875A] text-white rounded-xl p-5 shadow-sm">
        <h1 className="font-display text-lg font-bold">Bonjour, {user?.name}</h1>
        <p className="text-sm text-emerald-100/90 mt-1">
          {activeShop ? `Boutique : ${activeShop.name}` : "Aucune boutique"}
          {shops.length > 1 && ` · ${shops.length} boutiques`}
        </p>
      </div>

      {/* Sélecteur de période */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(periodLabels).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setPeriod(key)}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium border transition ${
              period === key
                ? "bg-[#00875A] text-white border-[#00875A]"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Indicateurs clés (KPIs) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="Chiffre d'affaires"
          value={formatXAF(stats?.revenue)}
          icon={Wallet}
          color="emerald"
        />
        <StatCard
          label="Dépenses"
          value={formatXAF(stats?.expenses)}
          icon={ArrowDownRight}
          color="red"
        />
        <StatCard
          label="Bénéfice Net"
          value={formatXAF(stats?.net_profit)}
          icon={TrendingUp}
          color="blue"
        />
        <StatCard
          label="Ventes"
          value={stats?.sales_count ?? 0}
          icon={Receipt}
          color="slate"
        />
      </div>

      {/* Top 5 produits + Alertes de stock */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Top produits */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h2 className="font-display font-bold text-[#11201B] text-sm mb-3 flex items-center gap-2">
            <Award className="w-4 h-4 text-[#00875A]" strokeWidth={1.75} />
            Top 5 produits ({periodLabels[period]})
          </h2>
          {stats?.top_products?.length > 0 ? (
            <div className="space-y-2.5">
              {stats.top_products.map((p, index) => (
                <div key={p.product_id} className="flex items-center gap-2.5 text-sm">
                  <span className="w-6 h-6 rounded-full bg-slate-100 text-[#11201B] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-[#11201B] truncate">{p.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {Number(p.total_qty).toLocaleString("fr-FR")} vendus
                    </div>
                  </div>
                  <div className="font-semibold text-[#11201B] text-sm whitespace-nowrap tabular-nums">
                    {formatXAF(p.total_revenue)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400 py-4 text-center">
              Aucune vente sur cette période
            </p>
          )}
        </div>

        {/* Alertes stock */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-[#11201B] text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#8A4B08]" strokeWidth={1.75} />
              Alertes stock
            </h2>
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={() => navigate("/catalogue")}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#00875A] hover:underline"
              >
                Voir tout
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
          {alerts.length > 0 ? (
            <div className="space-y-2.5">
              {alerts.slice(0, 5).map((a) => (
                <div key={a.product_id} className="flex items-center gap-2.5 text-sm">
                  <span className="w-2 h-2 rounded-full bg-[#B42318] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-[#11201B] truncate">{a.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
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
            <div className="flex items-center justify-center gap-2 text-sm text-[#00875A] py-4">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
              <span>Aucune alerte stock</span>
            </div>
          )}
        </div>
      </div>

      {/* Actions rapides */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => navigate("/caisse")}
          className="bg-[#00875A] text-white rounded-xl p-4 flex flex-col items-center justify-center gap-1.5 hover:bg-[#047857] transition"
        >
          <ShoppingCart className="w-5 h-5" strokeWidth={1.75} />
          <span className="text-xs font-semibold">Nouvelle vente</span>
        </button>
        <button
          type="button"
          onClick={() => navigate("/catalogue/nouveau")}
          className="bg-white border border-slate-200 text-[#11201B] rounded-xl p-4 flex flex-col items-center justify-center gap-1.5 hover:bg-slate-50 transition"
        >
          <PackagePlus className="w-5 h-5 text-[#00875A]" strokeWidth={1.75} />
          <span className="text-xs font-medium">Nouveau produit</span>
        </button>
        <button
          type="button"
          onClick={() => navigate("/achats/nouveau")}
          className="bg-white border border-slate-200 text-[#11201B] rounded-xl p-4 flex flex-col items-center justify-center gap-1.5 hover:bg-slate-50 transition"
        >
          <Truck className="w-5 h-5 text-[#00875A]" strokeWidth={1.75} />
          <span className="text-xs font-medium">Nouvel achat</span>
        </button>
        <button
          type="button"
          onClick={() => navigate("/ventes")}
          className="bg-white border border-slate-200 text-[#11201B] rounded-xl p-4 flex flex-col items-center justify-center gap-1.5 hover:bg-slate-50 transition"
        >
          <Receipt className="w-5 h-5 text-[#00875A]" strokeWidth={1.75} />
          <span className="text-xs font-medium">Historique ventes</span>
        </button>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color }) {
  const colors = {
    emerald: "bg-emerald-50/70 text-[#00875A] border-emerald-200",
    blue: "bg-blue-50/70 text-[#1D4ED8] border-blue-200",
    red: "bg-red-50/70 text-[#B42318] border-red-200",
    slate: "bg-white text-[#11201B] border-slate-200",
  };
  return (
    <div className={`rounded-xl border p-3.5 ${colors[color] || colors.slate}`}>
      <Icon className="w-4 h-4 mb-2 opacity-80" strokeWidth={1.75} />
      <div className="text-xs opacity-80">{label}</div>
      <div className="text-base font-bold mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}