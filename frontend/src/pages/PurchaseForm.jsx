import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function PurchaseForm() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();

  // === States ===
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // === Chargement initial ===
  useEffect(() => {
    async function load() {
      try {
        const [supp, prod] = await Promise.all([
          apiFetch("/suppliers"),
          apiFetch("/products?limit=500"),
        ]);
        setSuppliers(supp);
        setProducts(prod);
      } catch (err) {
        setError(err.message);
      }
    }
    load();
  }, []);

  // === Gestion des lignes ===
  function addLine() {
    setItems([
      ...items,
      { product_id: "", quantity: 1, unit_cost: 0 },
    ]);
  }

  function updateLine(index, field, value) {
    const newItems = [...items];
    newItems[index][field] = value;

    // Si on sélectionne un produit, pré-rempli le coût d'achat
    if (field === "product_id") {
      const prod = products.find((p) => p.id === value);
      if (prod) {
        newItems[index].unit_cost = Number(prod.purchase_price || 0);
      }
    }
    setItems(newItems);
  }

  function removeLine(index) {
    setItems(items.filter((_, i) => i !== index));
  }

  const total = items.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.unit_cost),
    0
  );

  // === Payload commun ===
  function buildPayload() {
    return {
      shop_id: activeShopId,
      supplier_id: supplierId,
      reference: reference || null,
      notes: null,
      items: items.map((i) => ({
        product_id: i.product_id,
        quantity: Number(i.quantity),
        unit_cost: Number(i.unit_cost),
      })),
    };
  }

  // === Enregistrer en brouillon ===
  async function saveDraft() {
    setError("");
    setLoading(true);
    try {
      const purchase = await apiFetch("/purchases", {
        method: "POST",
        body: JSON.stringify(buildPayload()),
      });
      navigate(`/achats/${purchase.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // === Enregistrer et envoyer ===
  async function saveAndOrder() {
    setError("");
    setLoading(true);
    try {
      const purchase = await apiFetch("/purchases", {
        method: "POST",
        body: JSON.stringify(buildPayload()),
      });
      await apiFetch(`/purchases/${purchase.id}/order`, { method: "POST" });
      navigate(`/achats/${purchase.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-xl border p-6 space-y-4">
      <h1 className="text-lg font-bold">Nouveau bon d'achat</h1>

      {error && (
        <div className="p-3 bg-red-50 text-red-700 rounded text-sm">
          {error}
        </div>
      )}

      {/* Fournisseur + Référence */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-slate-600">
            Fournisseur
          </label>
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="w-full mt-1 px-3 py-2 border rounded text-sm"
          >
            <option value="">-- Choisir --</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-600">
            Référence facture
          </label>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Ex: FACT-2026-001"
            className="w-full mt-1 px-3 py-2 border rounded text-sm"
          />
        </div>
      </div>

      {/* Lignes */}
      <div className="border-t pt-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-medium text-sm">Lignes d'achat</h3>
          <button
            type="button"
            onClick={addLine}
            className="text-sm text-emerald-700 font-medium hover:underline"
          >
            + Ajouter une ligne
          </button>
        </div>

        {items.length === 0 && (
          <p className="text-xs text-slate-400 py-2">
            Aucune ligne. Cliquez sur "+ Ajouter une ligne" pour commencer.
          </p>
        )}

        {items.map((item, index) => (
          <div key={index} className="grid grid-cols-12 gap-2 mb-2">
            <select
              value={item.product_id}
              onChange={(e) => updateLine(index, "product_id", e.target.value)}
              className="col-span-5 px-2 py-1.5 border rounded text-sm"
            >
              <option value="">-- Produit --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.001"
              value={item.quantity}
              onChange={(e) => updateLine(index, "quantity", e.target.value)}
              placeholder="Qté"
              className="col-span-2 px-2 py-1.5 border rounded text-sm"
            />
            <input
              type="number"
              step="0.01"
              value={item.unit_cost}
              onChange={(e) => updateLine(index, "unit_cost", e.target.value)}
              placeholder="Coût unitaire"
              className="col-span-3 px-2 py-1.5 border rounded text-sm"
            />
            <span className="col-span-1 text-sm text-right self-center font-medium">
              {(Number(item.quantity) * Number(item.unit_cost)).toLocaleString(
                "fr-FR"
              )}{" "}
              F
            </span>
            <button
              type="button"
              onClick={() => removeLine(index)}
              className="col-span-1 text-red-600 text-sm hover:underline"
            >
              🗑️
            </button>
          </div>
        ))}

        <div className="text-right font-bold text-base mt-3 pt-2 border-t">
          TOTAL: {total.toLocaleString("fr-FR")} XAF
        </div>
      </div>

      {/* Boutons finaux */}
      <div className="flex justify-end gap-2 pt-4 border-t">
        <button
          onClick={() => navigate("/achats")}
          className="px-4 py-2 text-sm bg-slate-100 rounded"
        >
          Annuler
        </button>
        <button
          onClick={saveDraft}
          disabled={loading || !supplierId || items.length === 0}
          className="px-4 py-2 text-sm bg-slate-700 text-white rounded disabled:opacity-50"
        >
          💾 Enregistrer brouillon
        </button>
        <button
          onClick={saveAndOrder}
          disabled={loading || !supplierId || items.length === 0}
          className="px-4 py-2 text-sm bg-emerald-600 text-white rounded disabled:opacity-50"
        >
          📤 Enregistrer & Envoyer
        </button>
      </div>
    </div>
  );
}