import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function Purchases() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();
  const [purchases, setPurchases] = useState([]);

  useEffect(() => {
    if (!activeShopId) return;
    apiFetch(`/purchases?shop_id=${activeShopId}`)
      .then(setPurchases)
      .catch(() => {});
  }, [activeShopId]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-lg font-bold">Achats fournisseurs</h1>
        <button
          onClick={() => navigate("/achats/nouveau")}
          className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium"
        >
          + Nouveau bon d'achat
        </button>
      </div>

      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-4 py-2">Référence</th>
              <th className="text-left px-4 py-2">Date</th>
              <th className="text-right px-4 py-2">Total</th>
              <th className="text-center px-4 py-2">Statut</th>
            </tr>
          </thead>
          <tbody>
            {purchases.map((p) => (
              <tr
                key={p.id}
                onClick={() => navigate(`/achats/${p.id}`)}
                className="border-t hover:bg-slate-50 cursor-pointer"
              >
                <td className="px-4 py-2 font-mono text-xs">{p.reference || p.id.slice(0, 8)}</td>
                <td className="px-4 py-2">{new Date(p.created_at).toLocaleDateString("fr-FR")}</td>
                <td className="px-4 py-2 text-right">
                  {Number(p.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2 text-center">{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {purchases.length === 0 && (
          <div className="text-center py-8 text-sm text-slate-500">Aucun achat</div>
        )}
      </div>
    </div>
  );
}