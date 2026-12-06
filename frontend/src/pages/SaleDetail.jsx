import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { formatQty } from "../utils/format";

export default function SaleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sale, setSale] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch(`/sales/${id}`).then(setSale).catch((err) => setError(err.message));
  }, [id]);

  async function handleCancel() {
    if (!confirm("Annuler cette vente ? Le stock sera restitué.")) return;
    try {
      await apiFetch(`/sales/${id}/cancel`, { method: "POST" });
      navigate("/ventes");
    } catch (err) { setError(err.message); }
  }

  if (!sale) return <div className="p-4">Chargement...</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button onClick={() => navigate("/ventes")} className="text-sm text-slate-600">
        ← Retour
      </button>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded">{error}</div>}

      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div className="flex justify-between">
          <div>
            <h1 className="text-xl font-bold">{sale.order_number}</h1>
            <p className="text-sm text-slate-500">
              {new Date(sale.confirmed_at).toLocaleString("fr-FR")}
            </p>
          </div>
          <span className="text-sm font-medium">{sale.status}</span>
        </div>

        <div className="border-t pt-3 space-y-2">
          {sale.items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span>{item.product_name || "—"} — {formatQty(item.quantity)} × {Number(item.unit_price).toLocaleString("fr-FR")} F</span>
              <span className="font-medium">{Number(item.line_total).toLocaleString("fr-FR")} F</span>
            </div>
          ))}
        </div>

        <div className="border-t pt-3 space-y-1 text-sm">
          <div className="flex justify-between">
            <span>Sous-total</span>
            <span>{Number(sale.subtotal).toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between">
            <span>Remise</span>
            <span>-{Number(sale.discount_amount).toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between font-bold text-lg pt-2 border-t">
            <span>TOTAL</span>
            <span>{Number(sale.total_amount).toLocaleString("fr-FR")} XAF</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>Payé</span>
            <span>{Number(sale.amount_paid).toLocaleString("fr-FR")} F</span>
          </div>
        </div>

        {sale.payments.length > 0 && (
          <div className="border-t pt-3">
            <h3 className="text-sm font-medium mb-2">Paiements</h3>
            {sale.payments.map((p) => (
              <div key={p.id} className="flex justify-between text-sm">
                <span>{p.method} {p.provider_ref && `(${p.provider_ref})`}</span>
                <span>{Number(p.amount).toLocaleString("fr-FR")} F</span>
              </div>
            ))}
          </div>
        )}

        {sale.status !== "cancelled" && Number(sale.amount_paid) === 0 && (
          <button
            onClick={handleCancel}
            className="w-full py-2 rounded-lg bg-red-50 text-red-700 text-sm font-medium"
          >
            Annuler cette vente
          </button>
        )}
      </div>
    </div>
  );
}