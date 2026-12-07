import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";

export default function PurchaseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [purchase, setPurchase] = useState(null);
  const [products, setProducts] = useState([]);   // ← AJOUTER CETTE LIGNE
  const [error, setError] = useState("");

  useEffect(() => {
    //Charge purchase et products en parralelle
    Promise.all([
      apiFetch(`/purchases/${id}`),
      apiFetch("/products"), //Ajouter
    ]).then(([p,prods]) => {
      setPurchase(p);
      setProducts(prods); //Ajouter
    }).catch((e) => setError(e.message));
    //(setPurchase).catch((e) => setError(e.message));
  }, [id]);

  //Fonction de lookup (a ajouter avant le `return`)
  function getProduct(productId){
    return products.find((p) => p.id === productId)
  }

    const sendWhatsApp = () => {
    if (!purchase) return;
    const text = `Bonjour, voici notre commande *${purchase.reference || purchase.id.slice(0, 8)}*.\nMontant Total : *${Number(purchase.total_amount).toLocaleString("fr-FR")} XAF*.\nMerci de préparer la livraison.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  async function handleOrder() {
    try {
      await apiFetch(`/purchases/${id}/order`, { method: "POST" });
      const updated = await apiFetch(`/purchases/${id}`);
      setPurchase(updated);
    } catch (err) { setError(err.message); }
  }

  async function handleReceive() {
    if (!confirm("Recevoir ce bon ? Le stock sera incrémenté.")) return;
    try {
      await apiFetch(`/purchases/${id}/receive`, { method: "POST" });
      const updated = await apiFetch(`/purchases/${id}`);
      setPurchase(updated);
    } catch (err) { setError(err.message); }
  }

  if (!purchase) return <div className="p-4">Chargement...</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button onClick={() => navigate("/achats")} className="text-sm text-slate-600">
        ← Retour
      </button>

      {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded">{error}</div>}

      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div className="flex justify-between">
          <div>
            <h1 className="text-xl font-bold">{purchase.reference || purchase.id.slice(0, 8)}</h1>
            <p className="text-sm text-slate-500">
              Statut: {purchase.status}
            </p>
          </div>
        </div>

        <div className="border-t pt-3 space-y-2">
            {purchase.items?.map((item) => {
              const product = getProduct(item.product_id);
              return (
                <div key={item.id} className="flex justify-between text-sm">
                  <span>
                    {product ? `${product.sku} ${product.name}` : item.product_id.slice(0, 8)}
                    {" — "}
                    {item.quantity} × {Number(item.unit_cost).toLocaleString("fr-FR")} F
                  </span>
                  <span className="font-medium">
                    {Number(item.line_total).toLocaleString("fr-FR")} F
                  </span>
                </div>
              );
            })}
        </div>

        <div className="border-t pt-3 text-right font-bold text-base">
          TOTAL: {Number(purchase.total_amount).toLocaleString("fr-FR")} XAF
        </div>
            <div className="flex flex-wrap gap-2 pt-3 border-t">
          {/* On affiche WhatsApp et PDF SEULEMENT si l'achat n'est pas encore reçu */}
          {purchase.status !== "received" && (
            <>
              <button onClick={sendWhatsApp} className="flex-1 py-2 bg-green-600 text-white rounded text-sm font-medium">
                📱 Envoyer sur WhatsApp
              </button>
              <button onClick={() => window.print()} className="flex-1 py-2 bg-slate-700 text-white rounded text-sm font-medium">
                🖨️ Générer le PDF
              </button>
            </>
          )}

          {purchase.status === "draft" && (
            <button onClick={handleOrder} className="flex-1 py-2 bg-blue-600 text-white rounded text-sm">
              Marquer commandé
            </button>
          )}
          {(purchase.status === "draft" || purchase.status === "ordered") && (
            <button onClick={handleReceive} className="flex-1 py-2 bg-emerald-600 text-white rounded text-sm">
              ✓ Recevoir (Stock +)
            </button>
          )}
        </div>
        
      </div>
    </div>
  );
}