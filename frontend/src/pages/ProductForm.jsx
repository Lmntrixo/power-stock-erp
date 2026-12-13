import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function ProductForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { enterprise } = useAuth();
  const isEdit = Boolean(id);

  // Type d'activité de l'entreprise (pilote l'affichage des champs métier)
  const businessType = enterprise?.business_type || "shop";

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    name: "",
    sku: "",
    unit: "pièce",
    sale_price: "",
    purchase_price: "",
    alert_threshold: 0,
    category_id: "",
  });

  // Champs spécifiques au métier stockés dans product.attributes
  const [attributes, setAttributes] = useState({});

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const cats = await apiFetch("/categories");
        setCategories(cats);

        if (isEdit) {
          const product = await apiFetch(`/products/${id}`);
          setForm({
            name: product.name,
            sku: product.sku,
            unit: product.unit,
            sale_price: product.sale_price,
            purchase_price: product.purchase_price,
            alert_threshold: product.alert_threshold,
            category_id: product.category_id || "",
          });
          setAttributes(product.attributes || {});
        }
      } catch (err) {
        setError(err.message);
      }
    }
    loadData();
  }, [id, isEdit]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // Met à jour un champ dans attributes (IMEI, date de péremption, dimensions, etc.)
  const handleAttrChange = (key, value) => {
    setAttributes((prev) => ({ ...prev, [key]: value }));
  };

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

    // Nettoie les attributs vides pour ne pas stocker de chaînes ""
    const cleanAttributes = Object.fromEntries(
      Object.entries(attributes).filter(([, v]) => v !== "" && v !== null && v !== undefined)
    );

    const payload = {
      ...form,
      sale_price: Number(form.sale_price),
      purchase_price: Number(form.purchase_price),
      alert_threshold: Number(form.alert_threshold),
      category_id: form.category_id === "" ? null : form.category_id,
      attributes: cleanAttributes,
    };

    try {
      if (isEdit) {
        await apiFetch(`/products/${id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      navigate("/catalogue");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-xl border border-slate-200 p-6 space-y-6">
      <h1 className="font-display text-lg font-bold text-[#11201B]">
        {isEdit ? "Modifier le produit" : "Nouveau produit"}
      </h1>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-[#B42318] text-sm rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-slate-600">Nom</label>
            <input
              required
              name="name"
              value={form.name}
              onChange={handleChange}
              className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">SKU</label>
            <input
              required
              name="sku"
              value={form.sku}
              onChange={handleChange}
              className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-600">Prix de Vente (XAF)</label>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              name="sale_price"
              value={form.sale_price}
              onChange={handleChange}
              className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Prix d'Achat (XAF)</label>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              name="purchase_price"
              value={form.purchase_price}
              onChange={handleChange}
              className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-600">
              Unité (pièce, kg, sac, boîte...)
            </label>
            <input
              required
              name="unit"
              value={form.unit}
              onChange={handleChange}
              className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600">Seuil d'alerte</label>
            <input
              required
              type="number"
              min="0"
              step="0.001"
              name="alert_threshold"
              value={form.alert_threshold}
              onChange={handleChange}
              className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm tabular-nums"
            />
          </div>

          <div className="md:col-span-2 space-y-2">
            <label className="text-xs font-medium text-slate-600">Catégorie</label>
            <div className="flex gap-2">
              <select
                name="category_id"
                value={form.category_id}
                onChange={handleChange}
                className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="">Sans catégorie</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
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
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm bg-white"
                />
                <button
                  type="button"
                  disabled={creatingCat || !newCatName.trim()}
                  onClick={handleCreateCategory}
                  className="px-3 py-1.5 bg-[#00875A] text-white rounded-lg text-xs font-medium disabled:opacity-50"
                >
                  {creatingCat ? "..." : "Créer"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewCat(false);
                    setNewCatName("");
                  }}
                  className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg text-xs font-medium"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ==================== CHAMPS MÉTIER SELON BUSINESS_TYPE ==================== */}
        {businessType === "phones" && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <h2 className="text-xs font-bold uppercase text-slate-600">
              Spécifications Téléphone / Électronique
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600">
                  IMEI / Numéro de série
                </label>
                <input
                  value={attributes.imei || ""}
                  onChange={(e) => handleAttrChange("imei", e.target.value)}
                  placeholder="Ex: 356789012345678"
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">État</label>
                <select
                  value={attributes.condition || "Neuf"}
                  onChange={(e) => handleAttrChange("condition", e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  <option value="Neuf">Neuf</option>
                  <option value="Reconditionné">Reconditionné</option>
                  <option value="Occasion">Occasion</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">Garantie (mois)</label>
                <input
                  type="number"
                  min="0"
                  value={attributes.warranty_months || ""}
                  onChange={(e) => handleAttrChange("warranty_months", e.target.value)}
                  placeholder="Ex: 6"
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Capacité / Couleur
                </label>
                <input
                  value={attributes.storage_color || ""}
                  onChange={(e) => handleAttrChange("storage_color", e.target.value)}
                  placeholder="Ex: 128 Go — Noir"
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {(businessType === "pharmacy" || businessType === "cosmetics") && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <h2 className="text-xs font-bold uppercase text-slate-600">
              Traçabilité {businessType === "pharmacy" ? "Pharmacie" : "Cosmétiques"}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Date de péremption
                </label>
                <input
                  type="date"
                  value={attributes.expiry_date || ""}
                  onChange={(e) => handleAttrChange("expiry_date", e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">N° de lot</label>
                <input
                  value={attributes.batch_number || ""}
                  onChange={(e) => handleAttrChange("batch_number", e.target.value)}
                  placeholder="Ex: LOT-2026-04"
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Contenance / Dosage
                </label>
                <input
                  value={attributes.dosage || ""}
                  onChange={(e) => handleAttrChange("dosage", e.target.value)}
                  placeholder="Ex: 250 ml / 500 mg"
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {businessType === "hardware" && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <h2 className="text-xs font-bold uppercase text-slate-600">
              Spécifications Quincaillerie
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600">Marque</label>
                <input
                  value={attributes.brand || ""}
                  onChange={(e) => handleAttrChange("brand", e.target.value)}
                  placeholder="Ex: Cimencam, Dangote..."
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Dimensions / Poids
                </label>
                <input
                  value={attributes.dimensions || ""}
                  onChange={(e) => handleAttrChange("dimensions", e.target.value)}
                  placeholder="Ex: 50 kg / 6 m"
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Conditionnement
                </label>
                <input
                  value={attributes.pack_unit || ""}
                  onChange={(e) => handleAttrChange("pack_unit", e.target.value)}
                  placeholder="Ex: Carton de 20 pcs"
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => navigate("/catalogue")}
            className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            Annuler
          </button>
          <button
            disabled={loading}
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-[#00875A] hover:bg-[#047857] rounded-lg disabled:opacity-50"
          >
            {loading ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      </form>
    </div>
  );
}