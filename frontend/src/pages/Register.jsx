import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Package } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Register() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    entreprise_name: "",
    business_type: "",
    address: "",
    currency: "XAF",
    owner_name: "",
    owner_phone: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await apiFetch("/auth/register", {
        method: "POST",
        body: JSON.stringify(form),
      });
      await login(form.owner_phone, form.password);
      navigate("/");
    } catch (err) {
      setError(err.message || "Erreur lors de l'inscription");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#00875A] text-white">
            <Package className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h1 className="font-display text-xl font-bold text-[#11201B]">
            Créer mon entreprise
          </h1>
          <p className="text-sm text-slate-500">
            Démarrez avec PowerStock en quelques secondes
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 text-[#B42318] text-sm border border-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-3">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Informations entreprise
            </h2>
            <input
              required
              name="entreprise_name"
              placeholder="Nom de l'entreprise"
              value={form.entreprise_name}
              onChange={handleChange}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            />
            <select
              required
              name="business_type"
              value={form.business_type}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            >
              <option value="">-- Choisissez votre secteur d'activité --</option>
                <option value="shop">Boutique / Commerce général</option>
                <option value="phones">Téléphones / Électronique</option>
                <option value="cosmetics">Cosmétiques / Beauté</option>
                <option value="pharmacy">Pharmacie</option>
                <option value="hardware">Quincaillerie</option>
                <option value="restaurant">Restaurant</option>
            </select>
          </div>

          <div className="space-y-3 pt-2">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Votre compte (Gérant / Propriétaire)
            </h2>
            <input
              required
              name="owner_name"
              placeholder="Votre nom complet"
              value={form.owner_name}
              onChange={handleChange}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            />
            <input
              required
              name="owner_phone"
              type="tel"
              placeholder="Téléphone (+237 6XX XX XX XX)"
              value={form.owner_phone}
              onChange={handleChange}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            />
            <input
              required
              name="password"
              type="password"
              placeholder="Mot de passe"
              value={form.password}
              onChange={handleChange}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            />
          </div>

          <button
            disabled={loading}
            type="submit"
            className="w-full py-3 rounded-lg bg-[#00875A] hover:bg-[#047857] disabled:opacity-50 text-white font-semibold text-sm transition"
          >
            {loading ? "Création..." : "Créer mon espace"}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-100 text-center">
          <Link to="/login" className="text-sm font-medium text-[#00875A] hover:underline">
            Déjà un compte ? Se connecter
          </Link>
        </div>
      </div>
    </div>
  );
}