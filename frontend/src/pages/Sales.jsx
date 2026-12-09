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
      } catch (err) { setError(err.message); }
    }
    load();
  }, [activeShopId, statusFilter, fromDate, toDate]);

  function statusBadge(status) {
    const map = {
      draft: "bg-slate-100 text-slate-700", confirmed: "bg-blue-100 text-blue-700",
      partially_paid: "bg-amber-100 text-amber-700", paid: "bg-emerald-100 text-emerald-700",
      cancelled: "bg-red-100 text-red-700",
    };
    const labels = {
      draft: "Brouillon", confirmed: "Confirmée", partially_paid: "Partiel",
      paid: "Payée", cancelled: "Annulée",
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${map[status]}`}>
        {labels[status]}
      </span>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barre d'outils */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold">Ventes</h1>
        
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">Tous les statuts</option>
            <option value="paid">Payées</option>
            <option value="partially_paid">Partielles</option>
            <option value="confirmed">Confirmées</option>
            <option value="cancelled">Annulées</option>
          </select>

          <div className="flex items-center gap-2 text-sm bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <span className="text-slate-500 text-xs">Du</span>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="bg-transparent text-sm focus:outline-none" />
            <span className="text-slate-500 text-xs">au</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="bg-transparent text-sm focus:outline-none" />
          </div>
        </div>
      </div>

      {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{error}</div>}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-4 py-2">N°</th>
              <th className="text-left px-4 py-2">Date</th>
              <th className="text-right px-4 py-2">Total</th>
              <th className="text-right px-4 py-2">Payé</th>
              <th className="text-center px-4 py-2">Statut</th>
            </tr>
          </thead>
          <tbody>
            {sales.map((sale) => (
              <tr
                key={sale.id}
                onClick={() => navigate(`/ventes/${sale.id}`)}
                className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-2 font-mono text-xs">{sale.order_number}</td>

                  <td className="px-4 py-2">
                    {sale.confirmed_at 
                      ? new Date(sale.confirmed_at).toLocaleDateString("fr-FR") 
                      : sale.created_at 
                        ? new Date(sale.created_at).toLocaleDateString("fr-FR")
                        : "—"}
                  </td>
                <td className="px-4 py-2 text-right font-medium">
                  {Number(sale.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2 text-right text-emerald-700">
                  {Number(sale.amount_paid).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2 text-center">{statusBadge(sale.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sales.length === 0 && (
          <div className="text-center py-8 text-sm text-slate-500">Aucune vente trouvée pour cette période.</div>
        )}
      </div>
    </div>
  );
}