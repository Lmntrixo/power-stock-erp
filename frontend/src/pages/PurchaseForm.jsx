import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Trash2, Save, Send, X } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function PurchaseForm() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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

  function addLine() {
    setItems([...items, { product_id: "", quantity: 1, unit_cost: 0 }]);
  }

  function updateLine(index, field, value) {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };

    // Pré-remplit automatiquement le coût d'achat quand un produit est sélectionné
    if (field === "product_id") {
      const prod = products.find((p) => p.id === value);
      newItems[index].unit_cost = prod ? Number(prod.purchase_price || 0) : 0;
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

  const hasInvalidLines = items.some((i) => !i.product_id || Number(i.quantity) <= 0);

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4">
      <h1 className="font-display text-lg font-bold text-[#11201B]">
        Nouveau bon d'achat
      </h1>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-[#B42318] rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* Fournisseur + Référence */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-slate-600">Fournisseur *</label>
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          >
            <option value="">-- Choisir un fournisseur --</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-600">
            Référence facture (optionnel)
          </label>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Ex: FACT-2026-001"
            className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          />
        </div>
      </div>

      {/* Lignes d'achat */}
      <div className="border-t border-slate-200 pt-4 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-semibold text-sm text-[#11201B]">Lignes d'achat</h3>
          <button
            type="button"
            onClick={addLine}
            className="inline-flex items-center gap-1.5 text-sm text-[#00875A] font-medium hover:underline"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Ajouter une ligne
          </button>
        </div>

        {items.length === 0 && (
          <p className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-lg">
            Aucune ligne. Cliquez sur « Ajouter une ligne » pour commencer.
          </p>
        )}

        <div className="space-y-2.5">
          {items.map((item, index) => (
            <div
              key={index}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 md:p-0 bg-slate-50 md:bg-transparent rounded-xl border border-slate-200 md:border-0 items-center"
            >
              {/* Recherche produit rapide */}
              <div className="md:col-span-5">
                <ProductSearchSelect
                  products={products}
                  value={item.product_id}
                  onChange={(prodId) => updateLine(index, "product_id", prodId)}
                />
              </div>

              {/* Quantité + Coût unitaire */}
              <div className="grid grid-cols-2 md:contents gap-2">
                <div className="md:col-span-2">
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={item.quantity}
                    onChange={(e) => updateLine(index, "quantity", e.target.value)}
                    placeholder="Qté"
                    className="w-full px-2.5 py-2 border border-slate-200 bg-white rounded-lg text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={item.unit_cost}
                    onChange={(e) => updateLine(index, "unit_cost", e.target.value)}
                    placeholder="Coût unitaire"
                    className="w-full px-2.5 py-2 border border-slate-200 bg-white rounded-lg text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#00875A]"
                  />
                </div>
              </div>

              {/* Sous-total ligne + bouton supprimer */}
              <div className="flex items-center justify-between md:contents">
                <span className="md:col-span-1 text-sm md:text-right font-semibold text-[#11201B] tabular-nums">
                  {(Number(item.quantity) * Number(item.unit_cost)).toLocaleString("fr-FR")} F
                </span>
                <button
                  type="button"
                  onClick={() => removeLine(index)}
                  className="md:col-span-1 inline-flex items-center justify-end p-1.5 text-[#B42318] hover:bg-red-50 rounded-lg"
                  title="Supprimer la ligne"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="text-right font-bold text-base text-[#11201B] mt-3 pt-3 border-t border-slate-200 tabular-nums">
          TOTAL : {total.toLocaleString("fr-FR")} XAF
        </div>
      </div>

      {/* Boutons finaux */}
      <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-slate-200">
        <button
          type="button"
          onClick={() => navigate("/achats")}
          className="px-4 py-2 text-sm bg-slate-100 text-slate-700 rounded-lg font-medium hover:bg-slate-200"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={saveDraft}
          disabled={loading || !supplierId || items.length === 0 || hasInvalidLines}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-[#11201B] text-white rounded-lg font-medium disabled:opacity-50"
        >
          <Save className="w-4 h-4" strokeWidth={1.75} />
          Enregistrer brouillon
        </button>
        <button
          type="button"
          onClick={saveAndOrder}
          disabled={loading || !supplierId || items.length === 0 || hasInvalidLines}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-[#00875A] hover:bg-[#047857] text-white rounded-lg font-medium disabled:opacity-50 transition"
        >
          <Send className="w-4 h-4" strokeWidth={1.75} />
          Enregistrer &amp; Commander
        </button>
      </div>
    </div>
  );
}

// ============================================================
// Sélecteur de produit avec recherche instantanée (nom, SKU, code-barres)
// ============================================================
function ProductSearchSelect({ products, value, onChange }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const selectedProduct = products.find((p) => p.id === value);

  const matches = products
    .filter((p) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    })
    .slice(0, 25); // Limite l'affichage pour garder une liste rapide

  if (selectedProduct) {
    return (
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-sm">
        <div className="min-w-0">
          <div className="font-medium text-[#11201B] truncate">{selectedProduct.name}</div>
          <div className="text-[11px] text-slate-500">SKU : {selectedProduct.sku}</div>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange("");
            setQuery("");
          }}
          className="p-1 text-slate-500 hover:text-[#B42318] rounded"
          title="Changer de produit"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
          strokeWidth={1.75}
        />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Taper nom, SKU ou code-barres..."
          className="w-full pl-8 pr-3 py-2 border border-slate-200 bg-white rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
        />
      </div>

      {open && (
        <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto">
          {matches.length === 0 ? (
            <div className="p-3 text-xs text-slate-400 text-center">Aucun produit trouvé</div>
          ) : (
            matches.map((p) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={() => {
                  onChange(p.id);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-emerald-50 border-b border-slate-100 last:border-0 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#11201B] truncate">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.sku}</div>
                </div>
                <span className="text-xs font-semibold text-[#00875A] whitespace-nowrap tabular-nums">
                  {Number(p.purchase_price || 0).toLocaleString("fr-FR")} F
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}