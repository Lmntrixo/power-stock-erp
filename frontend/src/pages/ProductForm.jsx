import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";

export default function ProductForm() {
  const { id } = useParams(); // Si id existe, c'est de l'édition. Sinon, création.
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    name: "", sku: "", unit: "pièce", sale_price: "", purchase_price: "", alert_threshold: 0, category_id: ""
  });
  // AJOUT : états pour créer une catégorie à la volée
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // 1. Charger les catégories + le produit si en mode édition
  useEffect(() => {
    async function loadData() {
      try {
        const cats = await apiFetch("/categories");
        setCategories(cats);
        
        if (isEdit) {
          const product = await apiFetch(`/products/${id}`);
          setForm({
            name: product.name, sku: product.sku, unit: product.unit,
            sale_price: product.sale_price, purchase_price: product.purchase_price,
            alert_threshold: product.alert_threshold, category_id: product.category_id || ""
          });
        }
      } catch (err) { setError(err.message); }
    }
    loadData();
  }, [id, isEdit]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // AJOUT : création rapide d'une catégorie via POST /categories
  const handleCreateCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    setError("");
    setCreatingCat(true);
    try {
      const created = await apiFetch("/categories", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      setCategories((prev) => [...prev, created]);
      setForm((prev) => ({ ...prev, category_id: created.id }));
      setNewCatName("");
      setShowNewCat(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    
    // On nettoie : conversion en nombres et gestion du category_id vide -> null
    const payload = {
      ...form,
      sale_price: Number(form.sale_price),
      purchase_price: Number(form.purchase_price),
      alert_threshold: Number(form.alert_threshold),
      category_id: form.category_id === "" ? null : form.category_id
    };

    try {
      if (isEdit) {
        await apiFetch(`/products/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await apiFetch("/products", { method: "POST", body: JSON.stringify(payload) });
      }
      navigate("/catalogue"); // Retour au catalogue
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  };

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-xl border border-slate-200 p-6 space-y-6">
      <h1 className="text-lg font-bold text-slate-900">{isEdit ? "Modifier le produit" : "Nouveau produit"}</h1>
      
      {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className="text-xs font-medium text-slate-600">Nom</label><input required name="name" value={form.name} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" /></div>
          <div><label className="text-xs font-medium text-slate-600">SKU</label><input required name="sku" value={form.sku} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" /></div>
          
          <div><label className="text-xs font-medium text-slate-600">Prix de Vente (XAF)</label><input required type="number" min="0" step="0.01" name="sale_price" value={form.sale_price} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" /></div>
          <div><label className="text-xs font-medium text-slate-600">Prix d'Achat (XAF)</label><input required type="number" min="0" step="0.01" name="purchase_price" value={form.purchase_price} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" /></div>
          
          <div><label className="text-xs font-medium text-slate-600">Unité (pièce, kg, sac)</label><input required name="unit" value={form.unit} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" /></div>
          <div><label className="text-xs font-medium text-slate-600">Seuil d'alerte</label><input required type="number" min="0" step="0.001" name="alert_threshold" value={form.alert_threshold} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" /></div>
          
          <div className="md:col-span-2 space-y-2">
            <label className="text-xs font-medium text-slate-600">Catégorie</label>
            <div className="flex gap-2">
              <select name="category_id" value={form.category_id} onChange={handleChange} className="flex-1 px-3 py-2 border rounded-lg text-sm">
                <option value="">Sans catégorie</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button
                type="button"
                onClick={() => setShowNewCat((v) => !v)}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-sm font-semibold"
                title="Nouvelle catégorie"
              >
                +
              </button>
            </div>

            {showNewCat && (
              <div className="flex gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCreateCategory();
                    }
                  }}
                  placeholder="Nom de la nouvelle catégorie..."
                  className="flex-1 px-3 py-1.5 border rounded-lg text-sm bg-white"
                />
                <button
                  type="button"
                  disabled={creatingCat || !newCatName.trim()}
                  onClick={handleCreateCategory}
                  className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {creatingCat ? "..." : "Créer"}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowNewCat(false); setNewCatName(""); }}
                  className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg text-xs font-medium"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t">
          <button type="button" onClick={() => navigate("/catalogue")} className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg">Annuler</button>
          <button disabled={loading} type="submit" className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg">{loading ? "Enregistrement..." : "Enregistrer"}</button>
        </div>
      </form>
    </div>
  );
}