import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { formatQty } from "../utils/format";

export default function SaleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sale, setSale] = useState(null);
  const [error, setError] = useState("");
   const [isReturning, setIsReturning] = useState(false);

  const [returnItem, setReturnItem] = useState(null); // L'item qu'on veut retourner
  const [returnQty, setReturnQty] = useState(1);
  const [returnReason, setReturnReason] = useState("");
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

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
    async function handleCancelSale() {
    if (!confirm("Voulez-vous vraiment annuler cette vente ? Le stock sera remis en rayon.")) return;
    try {
      await apiFetch(`/sales/${id}/cancel`, { method: "POST" });
      alert("Vente annulée avec succès.");
      navigate("/ventes");
    } catch (err) {
      alert(err.message);
    }
  }
    async function submitCancel() {
    if (!cancelReason.trim()) return alert("Le motif est obligatoire");
    try {
      await apiFetch(`/sales/${id}/cancel`, { 
        method: "POST",
        body: JSON.stringify({ reason: cancelReason })
      });
      alert("Vente annulée et stock remis à jour.");
      navigate("/ventes");
    } catch (err) {
      alert(err.message);
    }
  }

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
          <div key={item.id} className="flex justify-between items-center text-sm border-b py-2">
            <div className="flex-1">
              <span>{item.product_name || "—"}</span>
              <span className="text-xs text-slate-500 ml-2">
                {formatQty(item.quantity)} × {Number(item.unit_price).toLocaleString("fr-FR")} F
              </span>
            </div>
            <div className="flex items-center gap-2">
               <span className="font-medium">{Number(item.line_total).toLocaleString("fr-FR")} F</span>
               {/* BOUTON RETOUR */}
               {sale.status !== "cancelled" && (
                 <button onClick={() => setReturnItem(item)} className="text-red-500 text-xs hover:underline">
                   Retourner
                 </button>
               )}
            </div>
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
                {/* Bouton d'annulation - visible uniquement si la vente n'est pas déjà annulée */}
                {sale.status !== "cancelled" && (
          <div className="pt-4 border-t mt-4">
            <button
              onClick={() => setShowCancelModal(true)}
              className="w-full py-2 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm font-medium hover:bg-red-100"
            >
              Annuler complètement cette vente
            </button>
          </div>
        )}
        
        {/* MODAL D'ANNULATION */}
        {showCancelModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4">
              <h2 className="font-bold text-lg text-red-600">Annuler la vente ?</h2>
              <p className="text-sm text-slate-600">Cette action va remettre les produits en stock {sale.amount_paid > 0 ? "et générer un remboursement de " + Number(sale.amount_paid).toLocaleString("fr-FR") + " XAF." : "."}</p>
              
              <div>
                <label className="text-xs font-medium text-slate-600">Motif de l'annulation</label>
                <input 
                  value={cancelReason} 
                  onChange={(e) => setCancelReason(e.target.value)} 
                  placeholder="Ex: Erreur de caisse, client a changé d'avis..." 
                  className="w-full mt-1 px-3 py-2 border rounded-lg text-sm" 
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button onClick={() => setShowCancelModal(false)} className="flex-1 py-2 bg-slate-100 rounded-lg text-sm">Fermer</button>
                <button onClick={submitCancel} className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-medium">Confirmer</button>
              </div>
            </div>
          </div>
        )}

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
              {returnItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4">
            <h2 className="font-bold text-lg">Retour de marchandise</h2>
            <p className="text-sm">Article : {returnItem.product_name}</p>
            
            <div>
              <label className="text-xs font-medium">Quantité retournée (max {formatQty(returnItem.quantity)})</label>
              <input type="number" max={returnItem.quantity} value={returnQty} onChange={(e) => setReturnQty(Number(e.target.value))} className="w-full px-3 py-2 border rounded-lg mt-1" />
            </div>
            
            <div>
              <label className="text-xs font-medium">Motif</label>
              <input value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Ex: Produit défectueux" className="w-full px-3 py-2 border rounded-lg mt-1" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setReturnItem(null)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Annuler</button>
              <button 
              disabled={isReturning}
                onClick={async () => {
                  setIsReturning(true);
                  try {
                    // On utilise l'API stock-movements directement
                    await apiFetch("/stock-movements", {
                      method: "POST",
                      body: JSON.stringify({
                        shop_id: sale.shop_id,
                        product_id: returnItem.product_id,
                        movement_type: "customer_return",
                        quantity: returnQty, // Positif pour remettre en stock
                        reference_type: "sales_order",
                        reference_id: sale.id,
                        reason: returnReason
                      })
                    });
                    alert("Retour enregistré ! Le stock a été incrémenté.");
                    setReturnItem(null);
                    // Optionnel : recharger la page pour voir les changements
                    window.location.reload();
                  } catch (err) {
                    alert(err.message);
                  }finally {
                    setIsReturning(false);
                  }
                }}
                className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg disabled:opacity-50"
              >
                {isReturning ? "Enregistrement..." : "Valider le retour"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}