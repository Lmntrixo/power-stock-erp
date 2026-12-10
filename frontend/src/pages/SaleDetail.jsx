import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";


export default function SaleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sale, setSale] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [error, setError] = useState("");

  const [showPaymentModal, setShowPaymentModal] = useState(false);
const [paymentAmount, setPaymentAmount] = useState("");
  
  // Modal states
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  
  // Return states
  const [returnItem, setReturnItem] = useState(null);
  const [returnQty, setReturnQty] = useState(1);
  const [returnReason, setReturnReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function loadData() {
    try {
      const [saleData, customersData] = await Promise.all([
        apiFetch(`/sales/${id}`),
        apiFetch("/customers")
      ]);
      setSale(saleData);
      setCustomers(customersData);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, [id]);

  async function submitCancel() {
    if (!cancelReason.trim()) return alert("Le motif est obligatoire");
    setIsSubmitting(true);
    try {
      await apiFetch(`/sales/${id}/cancel`, { 
        method: "POST",
        body: JSON.stringify({ reason: cancelReason })
      });
      alert("Vente annulée avec succès.");
      navigate("/ventes");
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

    async function submitReturn() {
    if (!returnReason.trim()) return alert("Le motif est obligatoire");
    if (returnQty <= 0) return alert("Quantité invalide");
    
    setIsSubmitting(true);
    try {
      // ✅ APPEL DE LA NOUVELLE ROUTE MÉTIER
      await apiFetch(`/sales/${id}/return`, {
        method: "POST",
        body: JSON.stringify({
          reason: returnReason,
          items: [
            {
              product_id: returnItem.product_id,
              quantity: Number(returnQty)
            }
          ]
        })
      });
      alert("Retour enregistré ! Le stock et les finances ont été mis à jour.");
      setReturnItem(null);
      setReturnQty(1);
      setReturnReason("");
      loadData(); 
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!sale) return <div className="p-4">Chargement...</div>;

  const customerName = sale.customer_id 
    ? customers.find(c => c.id === sale.customer_id)?.name || "Client inconnu"
    : "Client passage";

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button onClick={() => navigate("/ventes")} className="text-sm text-slate-600 hover:text-slate-900">
        ← Retour aux ventes
      </button>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded">{error}</div>}

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        
        {/* En-tête Vente */}
        <div className="flex justify-between items-start border-b pb-4">
          <div>
            <h1 className="text-xl font-bold">{sale.order_number}</h1>
            <p className="text-sm text-slate-500">
              {sale.confirmed_at ? new Date(sale.confirmed_at).toLocaleString("fr-FR") : "—"}
            </p>
            <p className="text-sm font-medium mt-1">Client : <span className="text-emerald-700">{customerName}</span></p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
            sale.status === "cancelled" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"
          }`}>
            {sale.status}
          </span>
        </div>

        {/* Articles */}
        <div className="space-y-3">
          {sale.items.map((item) => {
            const maxReturnable = Number(item.quantity) - (item.returned_quantity || 0);
            
            return (
              <div key={item.id} className="flex justify-between items-center text-sm py-2 border-b border-slate-100">
                <div>
                  <div className="font-medium text-slate-900">{item.product_name || "—"}</div>
                  <div className="text-xs text-slate-500">
                    {Number(item.quantity)} × {Number(item.unit_price).toLocaleString("fr-FR")} F
                  </div>
                  {item.returned_quantity > 0 && (
                    <div className="text-xs text-amber-600 font-medium mt-0.5">
                      Déjà retourné : {item.returned_quantity}
                    </div>
                  )}
                </div>
                
                <div className="flex items-center gap-3">
                  <span className="font-medium">{Number(item.line_total).toLocaleString("fr-FR")} F</span>
                  
                  {sale.status !== "cancelled" && maxReturnable > 0 && (
                    <button 
                      onClick={() => setReturnItem({ ...item, maxReturnable })}
                      className="text-xs text-red-600 hover:underline font-medium"
                    >
                      Retourner
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Totaux */}
        <div className="border-t pt-4 space-y-1 text-sm">
          <div className="flex justify-between"><span>Sous-total</span><span>{Number(sale.subtotal).toLocaleString("fr-FR")} F</span></div>
          <div className="flex justify-between"><span>Remise</span><span>-{Number(sale.discount_amount).toLocaleString("fr-FR")} F</span></div>
          <div className="flex justify-between font-bold text-lg pt-2 border-t mt-2">
            <span>TOTAL</span><span>{Number(sale.total_amount).toLocaleString("fr-FR")} XAF</span>
          </div>
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Payé</span><span>{Number(sale.amount_paid).toLocaleString("fr-FR")} XAF</span>
          </div>
        </div>

        {/* Actions */}
        {sale.status !== "cancelled" && (
          <div className="pt-4 border-t border-slate-200">
            <button
              onClick={() => setShowCancelModal(true)}
              className="w-full py-3 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm font-bold hover:bg-red-100 transition"
            >
              Annuler complètement cette vente
            </button>
          </div>
        )}
        {sale.status !== "cancelled" && sale.amount_paid < sale.total_amount && (
          <div className="pt-4 border-t border-slate-200">
            <button
              onClick={() => {
                setPaymentAmount(Number(sale.total_amount) - Number(sale.amount_paid));
                setShowPaymentModal(true);
              }}
              className="w-full py-3 rounded-lg bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition"
            >
              💰 Encaisser le reste à payer ({(Number(sale.total_amount) - Number(sale.amount_paid)).toLocaleString("fr-FR")} XAF)
            </button>
          </div>
        )}
      </div>

      {/* --- MODAL : Annulation complète --- */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="font-bold text-lg text-red-600">Annuler la vente ?</h2>
            <p className="text-sm text-slate-600">
              Le stock restant sera remis en rayon. 
              {Number(sale.amount_paid) > 0 && ` Un remboursement de ${Number(sale.amount_paid).toLocaleString("fr-FR")} XAF sera enregistré.`}
            </p>
            <div>
              <label className="text-xs font-medium text-slate-600">Motif obligatoire</label>
              <input 
                value={cancelReason} 
                onChange={(e) => setCancelReason(e.target.value)} 
                placeholder="Ex: Erreur de caisse..." 
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm" 
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={() => setShowCancelModal(false)} className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium">Fermer</button>
              <button onClick={submitCancel} disabled={isSubmitting} className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-bold disabled:opacity-50">
                {isSubmitting ? "Annulation..." : "Confirmer l'annulation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL : Retour partiel --- */}
      {returnItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900">Retour de marchandise</h2>
            <p className="text-sm text-slate-600">
              Article : <span className="font-medium text-slate-900">{returnItem.product_name}</span>
              <br />
              Maximum retournable : <span className="font-bold text-emerald-600">{returnItem.maxReturnable}</span>
            </p>
            
            <div>
              <label className="text-xs font-medium text-slate-600">Quantité à retourner</label>
              <input 
                type="number" 
                min="1" 
                max={returnItem.maxReturnable} 
                value={returnQty} 
                onChange={(e) => setReturnQty(e.target.value)} 
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm" 
              />
            </div>
            
            <div>
              <label className="text-xs font-medium text-slate-600">Motif du retour</label>
              <input 
                value={returnReason} 
                onChange={(e) => setReturnReason(e.target.value)} 
                placeholder="Ex: Produit défectueux..." 
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm" 
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button onClick={() => setReturnItem(null)} className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium">Annuler</button>
              <button 
                onClick={submitReturn} 
                disabled={isSubmitting}
                className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-sm font-bold disabled:opacity-50"
              >
                {isSubmitting ? "Enregistrement..." : "Valider le retour"}
              </button>
            </div>
          </div>
        </div>
      )}
            {/* MODAL ENCAISSEMENT TARDIF */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="font-bold text-lg text-emerald-600">Encaisser un règlement</h2>
            <div className="bg-slate-50 p-3 rounded text-sm">
              Reste à payer : <strong>{(Number(sale.total_amount) - Number(sale.amount_paid)).toLocaleString("fr-FR")} XAF</strong>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Montant reçu (XAF)</label>
              <input 
                type="number" 
                value={paymentAmount} 
                onChange={(e) => setPaymentAmount(e.target.value)} 
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm font-bold" 
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={() => setShowPaymentModal(false)} className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium">Annuler</button>
              <button 
                onClick={async () => {
                  try {
                    await apiFetch(`/sales/${id}/payments`, {
                      method: "POST",
                      body: JSON.stringify({ method: "cash", amount: Number(paymentAmount) })
                    });
                    setShowPaymentModal(false);
                    loadData(); // Recharge les données de la vente
                  } catch (err) { alert(err.message); }
                }} 
                className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-sm font-bold"
              >
                Valider le paiement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}