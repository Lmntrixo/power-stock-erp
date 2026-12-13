import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  Users,
  Landmark,
  Smartphone,
  AlertTriangle,
  Search,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function Audit() {
  const { activeShopId, shops } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState("payments"); // payments | sellers | cash | actions
  const [period, setPeriod] = useState("month");
  const [scopeShop, setScopeShop] = useState("active"); // "active" | "all"
  const [methodFilter, setMethodFilter] = useState("");
  const [refSearch, setRefSearch] = useState("");

  const [sellers, setSellers] = useState([]);
  const [cashSessions, setCashSessions] = useState([]);
  const [paymentsData, setPaymentsData] = useState({ totals: {}, items: [] });
  const [actions, setActions] = useState([]);
  const [productsMap, setProductsMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const shopsMap = Object.fromEntries((shops || []).map((s) => [s.id, s.name]));

  const methodLabels = {
    cash: "Espèces",
    mtn_momo: "MTN MoMo",
    orange_money: "Orange Money",
    bank: "Virement",
    other: "Autre",
  };

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ period });
        if (scopeShop === "active" && activeShopId) {
          params.append("shop_id", activeShopId);
        }

        const payParams = new URLSearchParams(params);
        if (methodFilter) payParams.append("method", methodFilter);

        const [sel, cash, pay, act, prods] = await Promise.all([
          apiFetch(`/audit/sellers?${params}`),
          apiFetch(`/audit/cash-sessions?${params}`),
          apiFetch(`/audit/payments?${payParams}`),
          apiFetch(`/audit/sensitive-actions?${params}`),
          apiFetch("/products?limit=500"),
        ]);

        if (!cancelled) {
          setSellers(sel);
          setCashSessions(cash);
          setPaymentsData(pay);
          setActions(act);
          setProductsMap(Object.fromEntries(prods.map((p) => [p.id, p.name])));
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
  }, [period, scopeShop, activeShopId, methodFilter]);

  const filteredPayments = (paymentsData.items || []).filter((p) => {
    const q = refSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.provider_ref || "").toLowerCase().includes(q) ||
      (p.order_number || "").toLowerCase().includes(q) ||
      (p.received_by_name || "").toLowerCase().includes(q)
    );
  });

  const tabs = [
    { id: "payments", label: "Paiements & MoMo", icon: Smartphone },
    { id: "sellers", label: "Vendeurs", icon: Users },
    { id: "cash", label: "Clôtures de caisse", icon: Landmark },
    { id: "actions", label: "Actions sensibles", icon: AlertTriangle },
  ];

  return (
    <div className="space-y-4">
      {/* En-tête + Filtres globaux */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#00875A]" strokeWidth={1.75} />
          Audit & Traçabilité
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scopeShop}
            onChange={(e) => setScopeShop(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          >
            <option value="active">Boutique active</option>
            <option value="all">Toutes les boutiques</option>
          </select>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          >
            <option value="today">Aujourd'hui</option>
            <option value="week">7 derniers jours</option>
            <option value="month">30 derniers jours</option>
            <option value="all">Tout l'historique</option>
          </select>
        </div>
      </div>

      {/* Onglets */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border transition ${
                active
                  ? "bg-[#00875A] text-white border-[#00875A]"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.75} />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-[#B42318] text-sm rounded-xl">
          {error}
        </div>
      )}

      {loading && (
        <div className="text-sm text-slate-500 py-4">Chargement des données d'audit...</div>
      )}

      {/* ==================== ONGLET 1 : PAIEMENTS & MOMO ==================== */}
      {!loading && tab === "payments" && (
        <div className="space-y-4">
          {/* Cartes totaux par canal */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "MTN MoMo", val: paymentsData.totals?.mtn_momo || 0 },
              { label: "Orange Money", val: paymentsData.totals?.orange_money || 0 },
              { label: "Virements / Autres", val: (paymentsData.totals?.bank || 0) + (paymentsData.totals?.other || 0) },
              { label: "Espèces (net)", val: paymentsData.totals?.cash || 0 },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white rounded-xl border border-slate-200 p-3.5"
              >
                <div className="text-xs text-slate-500">{card.label}</div>
                <div className="font-display text-lg font-bold text-[#11201B] mt-1 tabular-nums">
                  {Number(card.val).toLocaleString("fr-FR")} F
                </div>
              </div>
            ))}
          </div>

          {/* Filtres canal + recherche référence */}
          <div className="flex flex-wrap gap-2">
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
            >
              <option value="">Tous les modes</option>
              <option value="mtn_momo">MTN MoMo</option>
              <option value="orange_money">Orange Money</option>
              <option value="bank">Virement bancaire</option>
              <option value="cash">Espèces</option>
              <option value="other">Autre</option>
            </select>

            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={refSearch}
                onChange={(e) => setRefSearch(e.target.value)}
                placeholder="Rechercher par référence (ex: REF...), N° vente ou caissier..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              />
            </div>
          </div>

          {/* Tableau Desktop */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Date</th>
                  <th className="text-left px-4 py-2.5">Vente</th>
                  <th className="text-left px-4 py-2.5">Mode</th>
                  <th className="text-left px-4 py-2.5">Référence</th>
                  <th className="text-left px-4 py-2.5">Caissier</th>
                  <th className="text-right px-4 py-2.5">Montant</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => p.order_id && navigate(`/ventes/${p.order_id}`)}
                    className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {p.paid_at ? new Date(p.paid_at).toLocaleString("fr-FR") : "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#1D4ED8]">
                      {p.order_number}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium">
                      {methodLabels[p.method] || p.method}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                      {p.provider_ref || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {p.received_by_name}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                        p.amount < 0 ? "text-[#B42318]" : "text-[#00875A]"
                      }`}
                    >
                      {Number(p.amount).toLocaleString("fr-FR")} F
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredPayments.length === 0 && (
              <div className="text-center py-8 text-sm text-slate-500">
                Aucun paiement trouvé.
              </div>
            )}
          </div>

          {/* Cartes Mobile */}
          <div className="md:hidden space-y-2.5">
            {filteredPayments.map((p) => (
              <div
                key={p.id}
                onClick={() => p.order_id && navigate(`/ventes/${p.order_id}`)}
                className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5 cursor-pointer"
              >
                <div className="flex justify-between items-center">
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                    {p.order_number}
                  </span>
                  <span
                    className={`font-bold text-sm tabular-nums ${
                      p.amount < 0 ? "text-[#B42318]" : "text-[#00875A]"
                    }`}
                  >
                    {Number(p.amount).toLocaleString("fr-FR")} F
                  </span>
                </div>
                <div className="text-xs text-slate-700 font-medium">
                  {methodLabels[p.method] || p.method}
                  {p.provider_ref ? ` • Réf : ${p.provider_ref}` : ""}
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>{p.received_by_name}</span>
                  <span>
                    {p.paid_at ? new Date(p.paid_at).toLocaleString("fr-FR") : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== ONGLET 2 : VENDEURS ==================== */}
      {!loading && tab === "sellers" && (
        <>
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Vendeur</th>
                  <th className="text-right px-4 py-2.5">Ventes</th>
                  <th className="text-right px-4 py-2.5">CA généré</th>
                  <th className="text-right px-4 py-2.5">Panier moyen</th>
                  <th className="text-right px-4 py-2.5">Remises</th>
                  <th className="text-right px-4 py-2.5">Annulées</th>
                </tr>
              </thead>
              <tbody>
                {sellers.map((s) => (
                  <tr key={s.user_id} className="border-t border-slate-100">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#11201B]">{s.name}</div>
                      <div className="text-xs text-slate-400">{s.role}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{s.sales_count}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-[#00875A] tabular-nums">
                      {Number(s.revenue).toLocaleString("fr-FR")} F
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {Number(s.avg_ticket).toLocaleString("fr-FR")} F
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#8A4B08] tabular-nums">
                      {Number(s.discounts).toLocaleString("fr-FR")} F
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#B42318] tabular-nums">
                      {s.cancelled_count} ({Number(s.cancelled_amount).toLocaleString("fr-FR")} F)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sellers.length === 0 && (
              <div className="text-center py-8 text-sm text-slate-500">
                Aucune vente sur cette période.
              </div>
            )}
          </div>

          <div className="md:hidden space-y-2.5">
            {sellers.map((s) => (
              <div
                key={s.user_id}
                className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5"
              >
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-sm text-[#11201B]">
                    {s.name} <span className="text-xs text-slate-400">({s.role})</span>
                  </span>
                  <span className="font-bold text-sm text-[#00875A] tabular-nums">
                    {Number(s.revenue).toLocaleString("fr-FR")} F
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-600 tabular-nums">
                  <span>{s.sales_count} ventes • Panier moy. {Number(s.avg_ticket).toLocaleString("fr-FR")} F</span>
                  <span className="text-[#B42318]">{s.cancelled_count} annul.</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ==================== ONGLET 3 : CLÔTURES DE CAISSE ==================== */}
      {!loading && tab === "cash" && (
        <>
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Ouverture / Clôture</th>
                  <th className="text-left px-4 py-2.5">Boutique & Caissier</th>
                  <th className="text-right px-4 py-2.5">Fond</th>
                  <th className="text-right px-4 py-2.5">Attendu</th>
                  <th className="text-right px-4 py-2.5">Compté</th>
                  <th className="text-right px-4 py-2.5">Écart</th>
                </tr>
              </thead>
              <tbody>
                {cashSessions.map((cs) => (
                  <tr key={cs.id} className="border-t border-slate-100">
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      <div>Ouv. : {cs.opened_at ? new Date(cs.opened_at).toLocaleString("fr-FR") : "—"}</div>
                      <div>
                        {cs.closed_at
                          ? `Clôt. : ${new Date(cs.closed_at).toLocaleString("fr-FR")}`
                          : "Session ouverte"}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <div className="font-semibold text-[#11201B]">
                        {shopsMap[cs.shop_id] || "Boutique"}
                      </div>
                      <div className="text-slate-500">{cs.user_name}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {Number(cs.initial_amount).toLocaleString("fr-FR")} F
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {Number(cs.expected_amount).toLocaleString("fr-FR")} F
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {cs.counted_amount !== null
                        ? `${Number(cs.counted_amount).toLocaleString("fr-FR")} F`
                        : "—"}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                        cs.variance === null
                          ? "text-slate-400"
                          : cs.variance === 0
                          ? "text-[#00875A]"
                          : cs.variance > 0
                          ? "text-[#1D4ED8]"
                          : "text-[#B42318]"
                      }`}
                    >
                      {cs.variance !== null
                        ? `${Number(cs.variance).toLocaleString("fr-FR")} F`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {cashSessions.length === 0 && (
              <div className="text-center py-8 text-sm text-slate-500">
                Aucune session de caisse enregistrée.
              </div>
            )}
          </div>

          <div className="md:hidden space-y-2.5">
            {cashSessions.map((cs) => (
              <div
                key={cs.id}
                className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5"
              >
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-[#11201B]">
                    {shopsMap[cs.shop_id] || "Boutique"} • {cs.user_name}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      cs.variance === null
                        ? "text-slate-400"
                        : cs.variance === 0
                        ? "text-[#00875A]"
                        : "text-[#B42318]"
                    }`}
                  >
                    Écart : {cs.variance !== null ? `${Number(cs.variance).toLocaleString("fr-FR")} F` : "Ouverte"}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {cs.opened_at ? new Date(cs.opened_at).toLocaleString("fr-FR") : "—"}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ==================== ONGLET 4 : ACTIONS SENSIBLES ==================== */}
      {!loading && tab === "actions" && (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {actions.map((a) => (
            <div key={a.id} className="p-3.5 flex flex-wrap justify-between gap-2 text-sm">
              <div>
                <div className="font-semibold text-[#11201B]">
                  {a.reference_type === "sales_order_cancel"
                    ? "Annulation de vente"
                    : a.movement_type === "customer_return"
                    ? "Retour client"
                    : "Ajustement de stock"}{" "}
                  — {productsMap[a.product_id] || "Produit"}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Par <strong>{a.user_name}</strong> • Motif : {a.reason || "Non précisé"}
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold tabular-nums text-[#11201B]">
                  Qté : {a.quantity > 0 ? `+${a.quantity}` : a.quantity}
                </div>
                <div className="text-xs text-slate-400">
                  {a.created_at ? new Date(a.created_at).toLocaleString("fr-FR") : "—"}
                </div>
              </div>
            </div>
          ))}
          {actions.length === 0 && (
            <div className="text-center py-8 text-sm text-slate-500">
              Aucune action sensible sur cette période.
            </div>
          )}
        </div>
      )}
    </div>
  );
}