import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function Purchases() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!activeShopId) return;
    Promise.all([
      apiFetch(`/purchases?shop_id=${activeShopId}`),
      apiFetch("/suppliers"),
    ])
      .then(([purc, supp]) => {
        setPurchases(purc);
        setSuppliers(supp);
      })
      .catch(console.error);
  }, [activeShopId]);

  const getSupplierName = (id) => {
    const s = suppliers.find((sup) => sup.id === id);
    return s ? s.name : "Fournisseur inconnu";
  };

  // Traduction propre des statuts d'achat en français
  function statusBadge(status) {
    const key = (status || "").toLowerCase();
    const styles = {
      draft: "bg-slate-100 text-slate-700",
      ordered: "bg-blue-50 text-[#1D4ED8]",
      partially_received: "bg-amber-50 text-[#8A4B08]",
      partial: "bg-amber-50 text-[#8A4B08]",
      received: "bg-emerald-50 text-[#00875A]",
      cancelled: "bg-red-50 text-[#B42318]",
    };
    const labels = {
      draft: "Brouillon",
      ordered: "Commandé",
      partially_received: "Partiel",
      partial: "Partiel",
      received: "Reçu",
      cancelled: "Annulé",
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[key] || styles.draft}`}>
        {labels[key] || status}
      </span>
    );
  }

  const filtered = purchases.filter(
    (p) =>
      (p.reference || "").toLowerCase().includes(search.toLowerCase()) ||
      getSupplierName(p.supplier_id).toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      {/* En-tête + recherche + bouton nouveau bon */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Achats fournisseurs</h1>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
            <input
              type="search"
              placeholder="Référence ou fournisseur..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-60 pl-9 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate("/achats/nouveau")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00875A] hover:bg-[#047857] text-white text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouveau bon
          </button>
        </div>
      </div>

      {/* Vue Mobile : cartes */}
      <div className="md:hidden space-y-2.5">
        {filtered.map((p) => (
          <div
            key={p.id}
            onClick={() => navigate(`/achats/${p.id}`)}
            className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2 active:bg-slate-50 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#11201B] truncate">
                {getSupplierName(p.supplier_id)}
              </span>
              {statusBadge(p.status)}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {p.reference || "Bon sans réf."} ·{" "}
                {p.ordered_at ? new Date(p.ordered_at).toLocaleDateString("fr-FR") : "—"}
              </span>
              <span className="text-sm font-bold text-[#11201B] tabular-nums">
                {Number(p.total_amount).toLocaleString("fr-FR")} XAF
              </span>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 text-center py-8 text-sm text-slate-500">
            Aucun achat trouvé.
          </div>
        )}
      </div>

      {/* Vue Ordinateur : tableau */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-4 py-2.5">Référence</th>
              <th className="text-left px-4 py-2.5">Fournisseur</th>
              <th className="text-left px-4 py-2.5">Date</th>
              <th className="text-right px-4 py-2.5">Total</th>
              <th className="text-center px-4 py-2.5">Statut</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr
                key={p.id}
                onClick={() => navigate(`/achats/${p.id}`)}
                className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                  {p.reference || "Bon sans réf."}
                </td>
                <td className="px-4 py-2.5 font-medium text-[#11201B]">
                  {getSupplierName(p.supplier_id)}
                </td>
                <td className="px-4 py-2.5">
                  {p.ordered_at ? new Date(p.ordered_at).toLocaleDateString("fr-FR") : "—"}
                </td>
                <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                  {Number(p.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2.5 text-center">{statusBadge(p.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="text-center py-8 text-sm text-slate-500">Aucun achat trouvé.</div>
        )}
      </div>
    </div>
  );
}