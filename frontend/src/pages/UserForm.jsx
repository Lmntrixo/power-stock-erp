import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";

export default function UserForm() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    role: "cashier",
    password: "",
    is_active: true,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      role: form.role,
      password: form.password,
      is_active: form.is_active,
    };

    try {
      await apiFetch("/users", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      navigate("/equipe");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button
        onClick={() => navigate("/equipe")}
        className="text-sm text-slate-600 hover:text-slate-900"
      >
        ← Retour à l'équipe
      </button>

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <h1 className="text-lg font-bold text-slate-900">Nouvel utilisateur</h1>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nom */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Nom complet <span className="text-red-500">*</span>
            </label>
            <input
              required
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Ex: Marie Ngo"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          {/* Téléphone + Email */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Téléphone <span className="text-red-500">*</span>
              </label>
              <input
                required
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="+237 6XX XXX XXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <p className="text-xs text-slate-400 mt-1">
                Utilisé pour la connexion. Doit être unique.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email
              </label>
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

          {/* Rôle */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Rôle <span className="text-red-500">*</span>
            </label>
            <select
              name="role"
              value={form.role}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="cashier">Caissier — vend, encaisse, consulte le stock</option>
              <option value="manager">Manager — gère le catalogue, les achats, l'équipe</option>
            </select>
            <p className="text-xs text-slate-400 mt-1">
              Le rôle "Propriétaire" n'est pas attribuable (il existe déjà).
            </p>
          </div>

          {/* Mot de passe */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Mot de passe <span className="text-red-500">*</span>
            </label>
            <input
              required
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              minLength={6}
              placeholder="Minimum 6 caractères"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <p className="text-xs text-slate-400 mt-1">
              Communiquez-le à l'utilisateur. Il pourra le changer plus tard via son profil.
            </p>
          </div>

          {/* Actif */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              name="is_active"
              checked={form.is_active}
              onChange={handleChange}
              className="w-4 h-4 rounded text-emerald-600"
            />
            <span className="text-sm text-slate-700">Compte actif dès la création</span>
          </label>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => navigate("/equipe")}
              className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? "Création..." : "Créer l'utilisateur"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}