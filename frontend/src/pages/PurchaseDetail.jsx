import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function PurchaseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
 const { enterprise, activeShop } = useAuth();
  const [purchase, setPurchase] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState("");

  // Modal réception
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receivedQty, setReceivedQty] = useState({}); // { item_id: qty }

  /*async function loadData() {
    try {
      const [purc, supp, prods] = await Promise.all([
        apiFetch(`/purchases/${id}`),
        apiFetch("/suppliers"),
        apiFetch("/products"),
      ]);
      setPurchase(purc);
      setSuppliers(supp);
      setProducts(prods);
    } catch (err) {
      setError(err.message);
    }
  }*/
  const loadData = useCallback(async () => {
    try {
      const [purc, supp, prods] = await Promise.all([
        apiFetch(`/purchases/${id}`),
        apiFetch("/suppliers"),
        // CORRIGE : limit=500 pour éviter que les produits > 100 s'affichent en UUID tronqué
        apiFetch("/products?limit=500"),
      ]);
      setPurchase(purc);
      setSuppliers(supp);
      setProducts(prods);
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  
  

  const getSupplierName = () => {
    const s = suppliers.find((sup) => sup.id === purchase?.supplier_id);
    return s ? s.name : "Fournisseur inconnu";
  };

  const getProductName = (pid) => {
    const p = products.find((prod) => prod.id === pid);
    return p ? `${p.sku} — ${p.name}` : pid.slice(0, 8);
  };

  async function handleOrder() {
    try {
      await apiFetch(`/purchases/${id}/order`, { method: "POST" });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleCancel() {
    if (!confirm("Annuler ce bon d'achat ?")) return;
    try {
      await apiFetch(`/purchases/${id}/cancel`, { method: "POST" });
      loadData();
    } catch (err) {
      alert(err.message);
    }
  }

  function openReceiveModal() {
    // Pré-remplit avec les quantités commandées
    const initial = {};
    purchase.items?.forEach((item) => {
      initial[item.id] = Number(item.quantity);
    });
    setReceivedQty(initial);
    setShowReceiveModal(true);
  }

  async function submitReceive() {
    try {
      const items = Object.entries(receivedQty).map(([itemId, qty]) => ({
        id: itemId,
        received_quantity: Number(qty),
      }));

      await apiFetch(`/purchases/${id}/receive`, {
        method: "POST",
        body: JSON.stringify({ items }),
      });

      alert("Réception enregistrée ! Le stock a été mis à jour.");
      setShowReceiveModal(false);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  }

  const sendWhatsApp = () => {
    if (!purchase) return;
    const text = `Bonjour, voici notre bon de commande *${purchase.reference || purchase.id.slice(0, 8)}* de ${enterprise?.name || "notre entreprise"}.\nMontant Total : *${Number(purchase.total_amount).toLocaleString("fr-FR")} XAF*.\nMerci de préparer la livraison.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  if (!purchase) return <div className="p-4">Chargement...</div>;

  const totalReceived = purchase.items?.reduce(
    (sum, i) => sum + (i.received_quantity || 0) * Number(i.unit_cost),
    0
  );

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <button
        onClick={() => navigate("/achats")}
        className="text-sm text-slate-600 hover:text-slate-900"
      >
        ← Retour aux achats
      </button>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded">{error}</div>}

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        {/* En-tête */}
        <div className="flex justify-between border-b pb-4">
          <div>
            <h1 className="text-xl font-bold">
              {purchase.reference || purchase.id.slice(0, 8)}
            </h1>
            <p className="text-sm text-slate-500">
              Fournisseur :{" "}
              <span className="font-medium text-slate-800">{getSupplierName()}</span>
            </p>
            <p className="text-xs text-slate-500">
              Créé le :{" "}
              {purchase.created_at
                ? new Date(purchase.created_at).toLocaleDateString("fr-FR")
                : "—"}
            </p>
            {purchase.received_at && (
              <p className="text-xs text-emerald-600">
                Reçu le :{" "}
                {new Date(purchase.received_at).toLocaleDateString("fr-FR")}
              </p>
            )}
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold uppercase h-fit ${
              purchase.status === "received"
                ? "bg-emerald-100 text-emerald-700"
                : purchase.status === "cancelled"
                ? "bg-red-100 text-red-700"
                : purchase.status === "ordered"
                ? "bg-blue-100 text-blue-700"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {purchase.status}
          </span>
        </div>

        {/* Articles */}
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-3 py-2">Produit</th>
              <th className="text-right px-3 py-2">Qté cmdée</th>
              <th className="text-right px-3 py-2">Qté reçue</th>
              <th className="text-right px-3 py-2">Coût unit.</th>
              <th className="text-right px-3 py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {purchase.items?.map((item) => (
              <tr key={item.id} className="border-t">
                <td className="px-3 py-2">{getProductName(item.product_id)}</td>
                <td className="px-3 py-2 text-right">{Number(item.quantity)}</td>
                <td className="px-3 py-2 text-right font-medium">
                  {Number(item.received_quantity || 0)}
                </td>
                <td className="px-3 py-2 text-right">
                  {Number(item.unit_cost).toLocaleString("fr-FR")} F
                </td>
                <td className="px-3 py-2 text-right font-medium">
                  {Number(item.line_total).toLocaleString("fr-FR")} F
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totaux */}
        <div className="border-t pt-3 text-right space-y-1">
          <div className="text-sm text-slate-600">
            Total commandé : {Number(purchase.total_amount).toLocaleString("fr-FR")} F
          </div>
          {purchase.status === "received" && (
            <div className="text-lg font-bold text-emerald-700">
              Total reçu : {Number(totalReceived).toLocaleString("fr-FR")} XAF
            </div>
          )}
        </div>

        {/* Actions selon statut */}
        <div className="flex flex-wrap gap-2 pt-4 border-t">
          {purchase.status === "draft" && (
            <>
              <button
                onClick={handleOrder}
                className="flex-1 py-2 bg-blue-600 text-white rounded text-sm font-medium"
              >
                📤 Envoyer au fournisseur
              </button>
              <button
                onClick={handleCancel}
                className="flex-1 py-2 bg-red-50 text-red-700 border border-red-200 rounded text-sm font-medium"
              >
                Annuler
              </button>
            </>
          )}

          {purchase.status === "ordered" && (
            <>
              <button
                onClick={sendWhatsApp}
                className="flex-1 py-2 bg-green-600 text-white rounded text-sm font-medium"
              >
                📱 Renvoyer sur WhatsApp
              </button>
              <button
                onClick={openReceiveModal}
                className="flex-1 py-2 bg-emerald-600 text-white rounded text-sm font-medium"
              >
                📦 Réceptionner la livraison
              </button>
              <button
                onClick={handleCancel}
                className="py-2 px-3 bg-red-50 text-red-700 border border-red-200 rounded text-sm font-medium"
              >
                Annuler
              </button>
            </>
          )}

          {purchase.status === "received" && (
            <div className="flex-1 py-2 bg-emerald-50 text-emerald-700 rounded text-sm font-medium text-center">
              ✅ Achat réceptionné — Stock mis à jour
            </div>
          )}

          {purchase.status === "cancelled" && (
            <div className="flex-1 py-2 bg-red-50 text-red-700 rounded text-sm font-medium text-center">
              ❌ Achat annulé
            </div>
          )}
        </div>
      </div>

      {/* MODAL : Réception avec ajustement */}
      {showReceiveModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-2xl w-full space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold">📦 Réception de la livraison</h2>
            <p className="text-xs text-slate-600">
              Ajustez les quantités <strong>réellement reçues</strong> si le
              fournisseur a livré moins que commandé. Les lignes à 0 ne créeront
              pas de mouvement de stock.
            </p>

            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase text-slate-500 border-b">
                  <th className="text-left py-2">Produit</th>
                  <th className="text-right py-2 w-24">Commandé</th>
                  <th className="text-right py-2 w-32">Reçu</th>
                </tr>
              </thead>
              <tbody>
                {purchase.items?.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="py-2">{getProductName(item.product_id)}</td>
                    <td className="py-2 text-right text-slate-500">
                      {Number(item.quantity)}
                    </td>
                    <td className="py-2 text-right">
                      <input
                        type="number"
                        min="0"
                        max={Number(item.quantity)}
                        step="0.001"
                        value={receivedQty[item.id] ?? ""}
                        onChange={(e) =>
                          setReceivedQty({
                            ...receivedQty,
                            [item.id]: e.target.value,
                          })
                        }
                        className="w-24 px-2 py-1 border rounded text-sm text-right"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex gap-2 pt-3 border-t">
              <button
                onClick={() => setShowReceiveModal(false)}
                className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium"
              >
                Annuler
              </button>
              <button
                onClick={submitReceive}
                className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-sm font-bold"
              >
                ✅ Valider la réception
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}