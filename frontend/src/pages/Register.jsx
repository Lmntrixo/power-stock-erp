import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Register() {
  const { login } = useAuth(); // On récupère login pour connecter l'user direct après
  const navigate = useNavigate();

  // État du formulaire : on regroupe les champs par entité (entreprise / owner)
  const [form, setForm] = useState({
    entreprise_name: "", business_type: "shop", address: "", currency: "XAF",
    owner_name: "", owner_phone: "", password: ""
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Met à jour le state quand l'utilisateur tape dans un champ
  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // 1. On crée l'entreprise et l'owner
      await apiFetch("/auth/register", { method: "POST", body: JSON.stringify(form) });
      
      // 2. On connecte automatiquement l'utilisateur avec les identifiants qu'il vient de créer
      await login(form.owner_phone, form.password);
      
      // 3. Redirection vers le dashboard
      navigate("/");
    } catch (err) {
      setError(err.message || "Erreur lors de l'inscription");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-6">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-emerald-600 text-white font-bold text-lg">POS</div>
          <h1 className="text-xl font-bold text-slate-900">Créer mon entreprise</h1>
          <p className="text-sm text-slate-500">Commencez à gérer votre stock</p>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm border border-red-200">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* --- Section Entreprise --- */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Informations Entreprise</h2>
            <input required name="entreprise_name" placeholder="Nom de l'entreprise" value={form.entreprise_name} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <select name="business_type" value={form.business_type} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm">
              <option value="shop">Boutique / Commerce</option>
              <option value="hardware">Quincaillerie</option>
              <option value="restaurant">Restaurant</option>
            </select>
          </div>

          {/* --- Section Owner --- */}
          <div className="space-y-3 pt-2">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Votre Compte (Owner)</h2>
            <input required name="owner_name" placeholder="Votre nom complet" value={form.owner_name} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input required name="owner_phone" type="tel" placeholder="Téléphone (+237...)" value={form.owner_phone} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input required name="password" type="password" placeholder="Mot de passe" value={form.password} onChange={handleChange} className="w-full px-3 py-2 border rounded-lg text-sm" />
          </div>

          <button disabled={loading} type="submit" className="w-full py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition">
            {loading ? "Création..." : "CRÉER MON ESPACE"}
          </button>
        </form>

        <div className="text-center">
          <Link to="/login" className="text-sm font-medium text-emerald-700 hover:underline">Déjà un compte ? Se connecter</Link>
        </div>
      </div>
    </div>
  );
}