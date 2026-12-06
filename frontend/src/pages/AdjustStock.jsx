import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function AdjustStock() {
  const { id } = useParams(); // id du produit
  const { activeShopId } = useAuth();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [movementType, setMovementType] = useState("adjustment"); // adjustment ou loss
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Charger les infos du produit
  useEffect(() => {
    apiFetch(`/products/${id}`).then(setProduct).catch(err => setError(err.message));
  }, [id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // Appel au backend pour créer un mouvement de stock
      await apiFetch("/stock-movements", {
        method: "POST",
        body: JSON.stringify({
          shop_id: activeShopId,
          product_id: id,
          movement_type: movementType,
          quantity: Number(quantity), // Le backend s'attend à une quantité signée (+/-)
          reason: reason
        })
      });
      navigate("/catalogue"); // Retour après succès
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  };

  if (!product) return <div className="p-4">Chargement...</div>;

  return (
    <div className="max-w-lg mx-auto bg-white rounded-xl border border-slate-200 p-6 space-y-6">
      <h1 className="text-lg font-bold text-slate-900">Ajuster le stock : {product.name}</h1>
      
      {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-sm font-medium text-slate-700">Type de mouvement</label>
          <select value={movementType} onChange={e => setMovementType(e.target.value)} className="w-full mt-1 px-3 py-2 border rounded-lg text-sm">
            <option value="adjustment">Ajustement (+ ou -)</option>
            <option value="loss">Perte / Casse (-)</option>
          </select>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">Quantité</label>
          <p className="text-xs text-slate-500 mb-1">
            {movementType === "loss" ? "Entrez un nombre négatif (ex: -5)" : "Entrez la quantité (+ pour ajouter, - pour retirer)"}
          </p>
          <input required type="number" step="0.001" value={quantity} onChange={e => setQuantity(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-sm" />
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">Motif (obligatoire)</label>
          <input required value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex: Inventaire, casse..." className="w-full mt-1 px-3 py-2 border rounded-lg text-sm" />
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t">
          <button type="button" onClick={() => navigate("/catalogue")} className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg">Annuler</button>
          <button disabled={loading} type="submit" className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg">{loading ? "Enregistrement..." : "Valider"}</button>
        </div>
      </form>
    </div>
  );
}