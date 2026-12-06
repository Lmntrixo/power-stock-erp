import { useState } from "react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function Shops() {
  const { user, shops, reloadSession } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", ville: "", adresse: "", phone_number: "", is_active:true});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const canManage = user?.role === "owner";

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/shops", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm({ name: "", ville: "", adresse: "", phone_number: "", is_active: true }); //AJOUTER
      setShowForm(false);
      await reloadSession(); // Met à jour le AuthContext avec la nouvelle boutique
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">Mes Boutiques</h1>
        {canManage && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
          >
            + Nouvelle boutique
          </button>
        )}
      </div>

      {showForm && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <h2 className="font-semibold text-sm">Créer une boutique</h2>
          {error && <div className="p-2 bg-red-50 text-red-700 text-sm rounded">{error}</div>}
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Nom</label>
              <input required value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Ex: Boutique Akwa" className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Ville</label>
              <input required value={form.ville} onChange={(e) => setForm({...form, ville: e.target.value})} placeholder="Ex: Douala" className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Adresse</label>
              <input value={form.adresse} onChange={(e) => setForm({...form, adresse: e.target.value})} placeholder="Ex: Rue des Palmiers" className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Téléphone</label>
              <input value={form.phone_number} onChange={(e) => setForm({...form, phone_number: e.target.value})} placeholder="Ex: +237..." className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2 mt-2">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg">Annuler</button>
              <button type="submit" disabled={loading} className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg disabled:opacity-50">
                {loading ? "Création..." : "Créer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {shops.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <div className="text-4xl mb-2">🏪</div>
          <p className="text-sm text-slate-500">Vous n'avez aucune boutique.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {shops.map((shop) => (
            <div key={shop.id} className="bg-white p-4 rounded-xl border border-slate-200">
              <h3 className="font-semibold text-slate-900">{shop.name}</h3>
              <p className="text-sm text-slate-600">📍 {shop.ville} - {shop.adresse}</p>
              {shop.phone_number && <p className="text-sm text-slate-600">📞 {shop.phone_number}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}