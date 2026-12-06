import { useState } from "react";
import {Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";

export default function Login() {
    const {login} = useAuth();
    const navigate = useNavigate();

    const [phone, setPhone] = useState("");
    const [password, setPassword] = useState("")
    const [showPassword, setShowPassord] = useState(false);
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
            setError(err.message || "Echec de la connexion");
        }finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
            <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-6">
                {/* En-tete Logo */}
                <div className="text-center space-y-1">
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-emerald-600 text-white font-bold text-lg">
                        POS
                    </div>
                    <h1 className="text-xl font-bold text-slate-900">Connexion Espace</h1>
                    <p className="text-sm text-slate-500">
                        Gestion de Stock &amp; Point de Vente
                    </p>
                </div>

                {/*Message d'erreur eventuel */}
                {error && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                        {error}
                    </div>
                )}

                {/* Formulaire */}
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label 
                        htmlFor="phone"
                        className="block text-sm font-medium text-slate-700 mb-1">
                            Telephone
                        </label>
                        <input 
                        id="phone"
                        type="tel"
                        required
                        placeholder="+237 6XX XX XX XX"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                         className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                    </div>

                    <div>
                        <label
                         htmlFor="password"
                         className="block text-sm font-medium text-slate-700 mb-1">
                            Mot de passe
                         </label>
                         <div className="relative">
                            <input
                                id="password" 
                                type={showPassword ? "text": "password"}
                                required
                                placeholder=".........."
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full px-3 py-2.5 pr-16 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" 
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassord(!showPassword)} 
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-800 px-2 py-1"
                            >
                                {showPassword ? "Masquer":"Voir"}
                            </button>
                         </div>
                    </div>

                    <button
                        type="submit"
                        disabled={submitting} 
                        className="w-full py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm transition"
                    >
                        {submitting ? "connexion..." : "SE CONNECTER"}
                    </button>
                </form>

                {/* Lien creation entreprise */}
                <div className="pt-2 border-t border-slate-100 text-center">
                    <Link
                        to="/register"
                        className="text-sm font-medium text-emerald-700 hover:underline"
                    >
                        Creer mon entreprise
                    </Link>
                </div>
            </div>
        </div>
    );
}
