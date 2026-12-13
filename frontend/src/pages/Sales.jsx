import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function Sales() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();
  const [sales, setSales] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activeShopId) return;
    async function load() {
      try {
        const params = new URLSearchParams({ shop_id: activeShopId });
        if (statusFilter) params.append("status", statusFilter);
        if (fromDate) params.append("from_date", new Date(fromDate).toISOString());
        if (toDate) params.append("to_date", new Date(toDate).toISOString());
        const data = await apiFetch(`/sales?${params}`);
        setSales(data);
      } catch (err) {
        setError(err.message);
      }
    }
    load();
  }, [activeShopId, statusFilter, fromDate, toDate]);

  function statusBadge(status) {
    const map = {
      draft: "bg-slate-100 text-slate-700",
      confirmed: "bg-blue-50 text-[#1D4ED8]",
      partially_paid: "bg-amber-50 text-[#8A4B08]",
      paid: "bg-emerald-50 text-[#00875A]",
      cancelled: "bg-red-50 text-[#B42318]",
    };
    const labels = {
      draft: "Brouillon",
      confirmed: "Confirmée",
      partially_paid: "Partiel",
      paid: "Payée",
      cancelled: "Annulée",
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${map[status] || map.draft}`}>
        {labels[status] || status}
      </span>
    );
  }

  function formatSaleDate(sale) {
    const raw = sale.confirmed_at || sale.created_at;
    return raw ? new Date(raw).toLocaleDateString("fr-FR") : "—";
  }

  return (
    <div className="space-y-4">
      {/* Barre d'outils */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Ventes</h1>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          >
            <option value="">Tous les statuts</option>
            <option value="paid">Payées</option>
            <option value="partially_paid">Partielles</option>
            <option value="confirmed">Confirmées</option>
            <option value="cancelled">Annulées</option>
          </select>

          <div className="flex items-center gap-2 text-sm bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <span className="text-slate-500 text-xs">Du</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent text-sm focus:outline-none"
            />
            <span className="text-slate-500 text-xs">au</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent text-sm focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-[#B42318] text-sm rounded-xl">
          {error}
        </div>
      )}

      {/* Vue Mobile : cartes simples et lisibles */}
      <div className="md:hidden space-y-2.5">
        {sales.map((sale) => (
          <div
            key={sale.id}
            onClick={() => navigate(`/ventes/${sale.id}`)}
            className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2 active:bg-slate-50 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#11201B]">
                #{sale.order_number}
              </span>
              {statusBadge(sale.status)}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{formatSaleDate(sale)}</span>
              <span className="text-sm font-bold text-[#11201B] tabular-nums">
                {Number(sale.total_amount).toLocaleString("fr-FR")} XAF
              </span>
            </div>
            <div className="flex justify-between text-xs pt-1 border-t border-slate-100">
              <span className="text-slate-500">Payé</span>
              <span className="font-medium text-[#00875A] tabular-nums">
                {Number(sale.amount_paid).toLocaleString("fr-FR")} XAF
              </span>
            </div>
          </div>
        ))}
        {sales.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 text-center py-8 text-sm text-slate-500">
            Aucune vente trouvée pour cette période.
          </div>
        )}
      </div>

      {/* Vue Ordinateur : tableau classique */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-4 py-2.5">N°</th>
              <th className="text-left px-4 py-2.5">Date</th>
              <th className="text-right px-4 py-2.5">Total</th>
              <th className="text-right px-4 py-2.5">Payé</th>
              <th className="text-center px-4 py-2.5">Statut</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((sale) => (
              <tr
                key={sale.id}
                onClick={() => navigate(`/ventes/${sale.id}`)}
                className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-2.5 font-mono text-xs">{sale.order_number}</td>
                <td className="px-4 py-2.5">{formatSaleDate(sale)}</td>
                <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                  {Number(sale.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2.5 text-right text-[#00875A] font-medium tabular-nums">
                  {Number(sale.amount_paid).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2.5 text-center">{statusBadge(sale.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sales.length === 0 && (
          <div className="text-center py-8 text-sm text-slate-500">
            Aucune vente trouvée pour cette période.
          </div>
        )}
      </div>
    </div>
  );
}