import { useState } from "react";
import { Plus, Store, MapPin, Phone } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

export default function Shops() {
  const { user, shops, reloadSession } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "",
    ville: "",
    adresse: "",
    phone_number: "",
    is_active: true,
  });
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
      setForm({ name: "", ville: "", adresse: "", phone_number: "", is_active: true });
      setShowForm(false);
      await reloadSession();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Mes Boutiques</h1>
        {canManage && !showForm && (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00875A] hover:bg-[#047857] text-white text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouvelle boutique
          </button>
        )}
      </div>

      {showForm && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <h2 className="font-display font-semibold text-sm text-[#11201B]">
            Créer une boutique
          </h2>
          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-[#B42318] text-sm rounded-lg">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Nom *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex: Boutique Akwa"
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Ville *</label>
              <input
                required
                value={form.ville}
                onChange={(e) => setForm({ ...form, ville: e.target.value })}
                placeholder="Ex: Douala"
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Adresse</label>
              <input
                value={form.adresse}
                onChange={(e) => setForm({ ...form, adresse: e.target.value })}
                placeholder="Ex: Rue des Palmiers"
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Téléphone</label>
              <input
                value={form.phone_number}
                onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                placeholder="Ex: +237..."
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-white bg-[#00875A] hover:bg-[#047857] rounded-lg disabled:opacity-50"
              >
                {loading ? "Création..." : "Créer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {shops.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200 space-y-2">
          <Store className="w-8 h-8 text-slate-300 mx-auto" strokeWidth={1.75} />
          <p className="text-sm text-slate-500">Vous n'avez aucune boutique.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {shops.map((shop) => (
            <div key={shop.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[#00875A] shrink-0" strokeWidth={1.75} />
                <h3 className="font-semibold text-[#11201B]">{shop.name}</h3>
              </div>
              <p className="text-sm text-slate-600 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                <span>
                  {shop.ville}
                  {shop.adresse ? ` - ${shop.adresse}` : ""}
                </span>
              </p>
              {shop.phone_number && (
                <p className="text-sm text-slate-600 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                  <span>{shop.phone_number}</span>
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}