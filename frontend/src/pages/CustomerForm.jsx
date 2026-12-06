import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiFetch } from "../api/client";

export default function CustomerForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    credit_limit: "",
    is_active: true,
  });
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(isEdit);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    async function load() {
      try {
        const c = await apiFetch(`/customers/${id}`);
        if (!cancelled) {
          setForm({
            name: c.name || "",
            phone: c.phone || "",
            email: c.email || "",
            address: c.address || "",
            credit_limit: c.credit_limit != null ? String(c.credit_limit) : "",
            is_active: c.is_active,
          });
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setFetching(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id, isEdit]);

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      credit_limit: form.credit_limit === "" ? null : Number(form.credit_limit),
      is_active: form.is_active,
    };

    try {
      if (isEdit) {
        await apiFetch(`/customers/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await apiFetch("/customers", { method: "POST", body: JSON.stringify(payload) });
      }
      navigate("/clients");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (fetching) return <div className="p-6 text-sm text-slate-500">Chargement...</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button onClick={() => navigate("/clients")} className="text-sm text-slate-600 hover:text-slate-900">
        ← Retour aux clients
      </button>

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <h1 className="text-lg font-bold text-slate-900">
          {isEdit ? "Modifier le client" : "Nouveau client"}
        </h1>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Nom <span className="text-red-500">*</span>
            </label>
            <input
              required
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Ex: Restaurant Le Palmier"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Téléphone</label>
              <input
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="+237 6XX XXX XXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                placeholder="optionnel"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Adresse</label>
            <input
              name="address"
              value={form.address}
              onChange={handleChange}
              placeholder="Ex: Douala, Akwa"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Plafond de crédit (XAF)
            </label>
            <input
              name="credit_limit"
              type="number"
              step="0.01"
              min="0"
              value={form.credit_limit}
              onChange={handleChange}
              placeholder="Laisser vide si pas de crédit"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <p className="text-xs text-slate-400 mt-1">
              Montant maximum de dettes autorisées. Vide = pas de crédit.
            </p>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              name="is_active"
              checked={form.is_active}
              onChange={handleChange}
              className="w-4 h-4 rounded text-emerald-600"
            />
            <span className="text-sm text-slate-700">Client actif</span>
          </label>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => navigate("/clients")}
              className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? "Enregistrement..." : isEdit ? "Enregistrer" : "Créer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}