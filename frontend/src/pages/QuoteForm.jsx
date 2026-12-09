import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function QuoteForm() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState(""); // Pour client occasionnel
  const [items, setItems] = useState([]); // [{ product_id, label, quantity, unit_price }]
  const [validUntil, setValidUntil] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!activeShopId) return;
    Promise.all([apiFetch("/products"), apiFetch("/customers")]).then(([p, c]) => {
      setProducts(p);
      setCustomers(c);
    });
  }, [activeShopId]);

  function addLine() {
    setItems([...items, { product_id: "", label: "", quantity: 1, unit_price: 0 }]);
  }

  function updateLine(index, field, value) {
    const newItems = [...items];
    newItems[index][field] = value;
    
    // Si on choisit un produit, on remplit auto le label et le prix
    if (field === "product_id") {
      const prod = products.find(p => p.id === value);
      if (prod) {
        newItems[index].label = prod.name;
        newItems[index].unit_price = Number(prod.sale_price);
      }
    }
    
    setItems(newItems);
  }

  function removeLine(index) {
    setItems(items.filter((_, i) => i !== index));
  }

  const total = items.reduce((sum, item) => sum + (Number(item.quantity) * Number(item.unit_price)), 0);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const payload = {
        shop_id: activeShopId,
        customer_id: customerId || null,
        customer_name: customerName || null,
        valid_until: validUntil ? new Date(validUntil).toISOString() : null,
        items: items.map(i => ({
          product_id: i.product_id || null,
          label: i.label,
          quantity: Number(i.quantity),
          unit_price: Number(i.unit_price)
        }))
      };
      
      await apiFetch("/quotes", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      
      navigate("/proformas");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <button onClick={() => navigate("/proformas")} className="text-sm text-slate-600 hover:text-slate-900">
        ← Retour aux proformas
      </button>

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <h1 className="text-lg font-bold text-slate-900">Nouveau Devis</h1>
        
        {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Client */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-b pb-4">
            <div>
              <label className="text-xs font-medium text-slate-600">Client enregistré</label>
              <select
                value={customerId}
                onChange={(e) => { setCustomerId(e.target.value); if(e.target.value) setCustomerName(""); }}
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
              >
                <option value="">-- Choisir un client --</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
                      <div>
            <label className="text-xs font-medium text-slate-600">Date de validité du devis (Optionnel)</label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
            />
          </div>
            <div>
              <label className="text-xs font-medium text-slate-600">OU Client occasionnel</label>
              <input
                value={customerName}
                onChange={(e) => { setCustomerName(e.target.value); if(e.target.value) setCustomerId(""); }}
                placeholder="Nom du client passage"
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
              />
            </div>
          </div>

          {/* Lignes */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-medium text-sm">Articles</h3>
              <button type="button" onClick={addLine} className="text-sm text-emerald-700 font-medium">
                + Ajouter un article
              </button>
            </div>
            
            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-12 gap-2 mb-2">
                <select
                  value={item.product_id}
                  onChange={(e) => updateLine(index, "product_id", e.target.value)}
                  className="col-span-5 px-2 py-1.5 border rounded text-sm"
                >
                  <option value="">-- Article libre --</option>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                
                <input
                  value={item.label}
                  onChange={(e) => updateLine(index, "label", e.target.value)}
                  placeholder="Description"
                  className="col-span-3 px-2 py-1.5 border rounded text-sm"
                />
                <input
                  type="number"
                  value={item.quantity}
                  onChange={(e) => updateLine(index, "quantity", e.target.value)}
                  placeholder="Qté"
                  className="col-span-1 px-2 py-1.5 border rounded text-sm"
                />
                <input
                  type="number"
                  value={item.unit_price}
                  onChange={(e) => updateLine(index, "unit_price", e.target.value)}
                  placeholder="Prix"
                  className="col-span-2 px-2 py-1.5 border rounded text-sm"
                />
                
                <button type="button" onClick={() => removeLine(index)} className="col-span-1 text-red-600 font-bold text-sm">
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="text-right font-bold text-lg pt-4 border-t">
            TOTAL: {total.toLocaleString("fr-FR")} XAF
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => navigate("/proformas")} className="px-4 py-2 text-sm text-slate-600 bg-slate-100 rounded-lg">
              Annuler
            </button>
            <button type="submit" disabled={loading || items.length === 0} className="px-4 py-2 text-sm text-white bg-emerald-600 rounded-lg disabled:opacity-50">
              {loading ? "Enregistrement..." : "Enregistrer le devis"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}