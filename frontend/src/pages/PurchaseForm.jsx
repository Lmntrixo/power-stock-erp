import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function PurchaseForm() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [items, setItems] = useState([]); // [{product_id, quantity, unit_cost}]
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([apiFetch("/suppliers"), apiFetch("/products")]).then(([s, p]) => {
      setSuppliers(s);
      setProducts(p);
    });
  }, []);

  function addLine() {
    setItems([...items, { product_id: "", quantity: 1, unit_cost: 0 }]);
  }

  function updateLine(index, field, value) {
    const newItems = [...items];
    newItems[index][field] = value;
    setItems(newItems);
  }

  function removeLine(index) {
    setItems(items.filter((_, i) => i !== index));
  }

  const total = items.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.unit_cost),
    0
  );

  async function handleSubmit(receiveNow) {
    setError("");
    setLoading(true);
    try {
      // 1. Crée le bon d'achat en draft
      const purchase = await apiFetch("/purchases", {
        method: "POST",
        body: JSON.stringify({
          shop_id: activeShopId,
          supplier_id: supplierId,
          reference: reference || null,
          notes: null,
          items: items.map((i) => ({
            product_id: i.product_id,
            quantity: Number(i.quantity),
            unit_cost: Number(i.unit_cost),
          })),
        }),
      });

      // 2. Si l'utilisateur veut recevoir immédiatement
      if (receiveNow) {
        await apiFetch(`/purchases/${purchase.id}/order`, { method: "POST" });
        await apiFetch(`/purchases/${purchase.id}/receive`, { method: "POST" });
      }

      navigate("/achats");
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-xl border p-6 space-y-4">
      <h1 className="text-lg font-bold">Nouveau bon d'achat</h1>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded text-sm">{error}</div>}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium">Fournisseur</label>
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="w-full mt-1 px-3 py-2 border rounded text-sm"
          >
            <option value="">-- Choisir --</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium">Référence facture</label>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Ex: FACT-2026-001"
            className="w-full mt-1 px-3 py-2 border rounded text-sm"
          />
        </div>
      </div>

      <div className="border-t pt-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-medium text-sm">Lignes d'achat</h3>
          <button type="button" onClick={addLine} className="text-sm text-emerald-700">
            + Ajouter une ligne
          </button>
        </div>

        {items.map((item, index) => (
          <div key={index} className="grid grid-cols-12 gap-2 mb-2">
            <select
              value={item.product_id}
              onChange={(e) => updateLine(index, "product_id", e.target.value)}
              className="col-span-5 px-2 py-1.5 border rounded text-sm"
            >
              <option value="">-- Produit --</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input
              type="number"
              value={item.quantity}
              onChange={(e) => updateLine(index, "quantity", e.target.value)}
              placeholder="Qté"
              className="col-span-2 px-2 py-1.5 border rounded text-sm"
            />
            <input
              type="number"
              value={item.unit_cost}
              onChange={(e) => updateLine(index, "unit_cost", e.target.value)}
              placeholder="Coût unitaire"
              className="col-span-3 px-2 py-1.5 border rounded text-sm"
            />
            <span className="col-span-1 text-sm text-right self-center">
              {(Number(item.quantity) * Number(item.unit_cost)).toLocaleString("fr-FR")} F
            </span>
            <button
              type="button"
              onClick={() => removeLine(index)}
              className="col-span-1 text-red-600 text-sm"
            >
              🗑️
            </button>
          </div>
        ))}

        <div className="text-right font-bold text-base mt-3 pt-2 border-t">
          TOTAL: {total.toLocaleString("fr-FR")} XAF
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-4 border-t">
        <button onClick={() => navigate("/achats")} className="px-4 py-2 text-sm bg-slate-100 rounded">
          Annuler
        </button>
        <button
          onClick={() => handleSubmit(false)}
          disabled={loading || !supplierId || items.length === 0}
          className="px-4 py-2 text-sm bg-slate-700 text-white rounded disabled:opacity-50"
        >
          Enregistrer brouillon
        </button>
        <button
          onClick={() => handleSubmit(true)}
          disabled={loading || !supplierId || items.length === 0}
          className="px-4 py-2 text-sm bg-emerald-600 text-white rounded disabled:opacity-50"
        >
          ✓ Enregistrer & Recevoir
        </button>
      </div>
    </div>
  );
}