import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Package, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/useAuth";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await login(phone.trim(), password);
      navigate("/");
    } catch (err) {
      setError(err.message || "Échec de la connexion");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-6">
        {/* Identité PowerStock */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#00875A] text-white">
            <Package className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h1 className="font-display text-xl font-bold text-[#11201B]">PowerStock</h1>
          <p className="text-sm text-slate-500">Gestion de Stock &amp; Point de Vente</p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[#B42318] text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-1">
              Téléphone
            </label>
            <input
              id="phone"
              type="tel"
              required
              placeholder="+237 6XX XX XX XX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-[#11201B] focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
              Mot de passe
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2.5 pr-11 rounded-lg border border-slate-300 text-[#11201B] focus:outline-none focus:ring-2 focus:ring-[#00875A]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#11201B] p-1"
                aria-label={showPassword ? "Masquer" : "Afficher"}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#00875A] hover:bg-[#047857] disabled:opacity-50 text-white font-semibold text-sm transition"
          >
            {submitting ? "Connexion..." : "Se connecter"}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-100 text-center">
          <Link to="/register" className="text-sm font-medium text-[#00875A] hover:underline">
            Créer mon entreprise
          </Link>
        </div>
      </div>
    </div>
  );
}