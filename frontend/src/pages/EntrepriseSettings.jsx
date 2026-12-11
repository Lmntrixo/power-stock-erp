import { useState, useEffect } from "react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace("/api", "");

function buildFormFromEnterprise(enterprise) {
  return {
    name: enterprise?.name || "",
    address: enterprise?.address || "",
    email: enterprise?.email || "",
    phone_number: enterprise?.phone_number || "",
    business_type: enterprise?.business_type || "",
    currency: enterprise?.currency || "XAF",
    niu: enterprise?.niu || "",
    legal_mention: enterprise?.legal_mention || "",
  };
}

export default function EnterpriseSettings() {
  const { user, enterprise, reloadSession } = useAuth();

  const [form, setForm] = useState(buildFormFromEnterprise(null));
  const [isEditing, setIsEditing] = useState(false);
  const [logoPreview, setLogoPreview] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (enterprise) {
      setForm(buildFormFromEnterprise(enterprise));
      if (enterprise.logo_url) {
        setLogoPreview(`${API_BASE}${enterprise.logo_url}`);
      }
    }
  }, [enterprise]);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function handleCancelEdit() {
    setForm(buildFormFromEnterprise(enterprise));
    setIsEditing(false);
    setError("");
  }

  function handleLogoSelect(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setError("Le logo ne doit pas dépasser 2 Mo");
      return;
    }

    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function uploadLogo() {
    if (!logoFile) return;
    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", logoFile);

      await apiFetch("/entreprises/me/logo", {
        method: "POST",
        body: formData,
      });

      await reloadSession();
      setLogoFile(null);
      setSuccess("Logo mis à jour !");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        ...form,
        email: form.email.trim() || null,
        phone_number: form.phone_number.trim() || null,
        address: form.address.trim() || null,
        niu: form.niu.trim() || null,
        legal_mention: form.legal_mention.trim() || null,
      };

      await apiFetch("/entreprises/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await reloadSession();
      setIsEditing(false);
      setSuccess("Paramètres enregistrés !");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (user?.role !== "owner") {
    return (
      <div className="p-6 bg-amber-50 text-amber-800 rounded-xl">
        Seul le propriétaire peut modifier les paramètres de l'entreprise.
      </div>
    );
  }

  const inputClass = `w-full mt-1 px-3 py-2 border rounded-lg text-sm transition-colors ${
    isEditing ? "bg-white text-slate-900" : "bg-slate-50 text-slate-600 cursor-not-allowed"
  }`;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Paramètres de l'entreprise</h1>
      </div>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}
      {success && <div className="p-3 bg-emerald-50 text-emerald-700 rounded-lg text-sm">{success}</div>}

      {/* SECTION LOGO */}
      <div className="bg-white rounded-xl border p-6 space-y-4">
        <h2 className="font-semibold text-sm text-slate-700">Logo de l'entreprise</h2>

        <div className="flex items-center gap-4">
          <div className="w-24 h-24 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
            {logoPreview ? (
              <img src={logoPreview} alt="Logo" className="w-full h-full object-contain" />
            ) : (
              <span className="text-xs text-slate-400">Aucun logo</span>
            )}
          </div>

          <div className="flex-1 space-y-2">
            <label className="inline-block px-4 py-2 bg-slate-100 rounded-lg text-sm font-medium cursor-pointer hover:bg-slate-200">
              📁 Choisir un fichier
              <input
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                onChange={handleLogoSelect}
                className="hidden"
              />
            </label>
            <p className="text-xs text-slate-500">
              PNG, JPG, SVG ou WebP — 2 Mo max — format carré recommandé (ex: 256×256)
            </p>

            {logoFile && (
              <button
                type="button"
                onClick={uploadLogo}
                disabled={uploading}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
              >
                {uploading ? "Upload..." : "📤 Envoyer le logo"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SECTION INFOS */}
      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm text-slate-700">Informations de l'entreprise</h2>
          {!isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium"
            >
              ✏️ Modifier
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Nom de l'entreprise *</label>
              <input
                name="name"
                required
                disabled={!isEditing}
                value={form.name}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Type d'activité</label>
              <select
                name="business_type"
                disabled={!isEditing}
                value={form.business_type}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="shop">Boutique / Commerce</option>
                <option value="hardware">Quincaillerie</option>
                <option value="restaurant">Restaurant</option>
                <option value="pharmacy">Pharmacie</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Téléphone</label>
              <input
                name="phone_number"
                disabled={!isEditing}
                value={form.phone_number}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Email</label>
              <input
                name="email"
                type="email"
                disabled={!isEditing}
                value={form.email}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-medium text-slate-600">Adresse</label>
              <input
                name="address"
                disabled={!isEditing}
                value={form.address}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Devise</label>
              <input
                name="currency"
                disabled={!isEditing}
                value={form.currency}
                onChange={handleChange}
                className={inputClass}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">NIU (Numéro d'Identifiant Unique)</label>
              <input
                name="niu"
                disabled={!isEditing}
                value={form.niu}
                onChange={handleChange}
                placeholder="Ex: M1234567890123"
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-medium text-slate-600">
                Mentions légales (affichées sur la facture)
              </label>
              <input
                name="legal_mention"
                disabled={!isEditing}
                value={form.legal_mention}
                onChange={handleChange}
                placeholder="Ex: Pharmacie autorisée N°XXXX — RC/DLA/2024/B/1234"
                className={inputClass}
              />
            </div>
          </div>

          {isEditing && (
            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={loading}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading ? "Enregistrement..." : "💾 Enregistrer"}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}