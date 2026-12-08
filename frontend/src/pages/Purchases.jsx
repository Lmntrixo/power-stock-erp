import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
      apiFetch("/suppliers")
    ]).then(([purc, supp]) => {
      setPurchases(purc);
      setSuppliers(supp);
    }).catch(console.error);
  }, [activeShopId]);

  const getSupplierName = (id) => {
    const s = suppliers.find(sup => sup.id === id);
    return s ? s.name : "Fournisseur inconnu";
  };

  const filtered = purchases.filter(p => 
    (p.reference || "").toLowerCase().includes(search.toLowerCase()) ||
    getSupplierName(p.supplier_id).toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold">Achats fournisseurs</h1>
        <div className="flex gap-2">
          <input 
            type="search" 
            placeholder="Référence ou Fournisseur..." 
            value={search} 
            onChange={e => setSearch(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none"
          />
          <button
            onClick={() => navigate("/achats/nouveau")}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium"
          >
            + Nouveau bon
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-4 py-2">Référence</th>
              <th className="text-left px-4 py-2">Fournisseur</th>
              <th className="text-left px-4 py-2">Date</th>
              <th className="text-right px-4 py-2">Total</th>
              <th className="text-center px-4 py-2">Statut</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr
                key={p.id}
                onClick={() => navigate(`/achats/${p.id}`)}
                className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-2 font-mono text-xs">{p.reference || p.id.slice(0, 8)}</td>
                <td className="px-4 py-2 font-medium">{getSupplierName(p.supplier_id)}</td>
                <td className="px-4 py-2">
                   {p.ordered_at ? new Date(p.ordered_at).toLocaleDateString("fr-FR") : "—"}
                </td>
                <td className="px-4 py-2 text-right font-medium">
                  {Number(p.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2 text-center text-xs font-medium uppercase tracking-wide text-slate-600">
                  {p.status}
                </td>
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