import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Suppliers() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Liste des fournisseurs récupérée depuis le backend
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Seul l'owner peut supprimer (RBAC backend)
  const canDelete = user?.role === "owner";
  // Owner + manager peuvent créer/éditer
  const canManage = user?.role === "owner" || user?.role === "manager";

  // Charge les fournisseurs au mount
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiFetch("/suppliers");
        if (!cancelled) {
          setSuppliers(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  // Suppression : soft delete côté backend, on rafraîchit la liste
  async function handleDelete(supplier) {
    if (!confirm(`Supprimer le fournisseur "${supplier.name}" ?`)) return;
    try {
      await apiFetch(`/suppliers/${supplier.id}`, { method: "DELETE" });
      setSuppliers(suppliers.filter((s) => s.id !== supplier.id));
    } catch (err) {
      setError(err.message);
    }
  }

  // === Rendu ===
  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Chargement...</div>;
  }

  return (
    <div className="space-y-4">
      {/* En-tête avec bouton "Nouveau" */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">Fournisseurs</h1>
        {canManage && (
          <button
            type="button"
            onClick={() => navigate("/fournisseurs/nouveau")}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
          >
            + Nouveau
          </button>
        )}
      </div>

      {/* Erreur éventuelle */}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Liste vide */}
      {suppliers.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <div className="text-4xl mb-2">🚚</div>
          <p className="text-sm text-slate-500">Aucun fournisseur.</p>
          {canManage && (
            <button
              type="button"
              onClick={() => navigate("/fournisseurs/nouveau")}
              className="mt-3 text-sm text-emerald-700 hover:underline font-medium"
            >
              Créer le premier fournisseur
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {suppliers.map((supplier) => (
            <div
              key={supplier.id}
              className="bg-white rounded-xl border border-slate-200 p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-slate-900 text-sm truncate">
                    {supplier.name}
                  </h2>
                  <div className="text-xs text-slate-500 mt-0.5 space-y-0.5">
                    {supplier.phone && <div>📞 {supplier.phone}</div>}
                    {supplier.email && <div>✉️ {supplier.email}</div>}
                    {supplier.address && <div>📍 {supplier.address}</div>}
                  </div>
                  {supplier.notes && (
                    <p className="text-xs text-slate-400 mt-1 italic truncate">
                      {supplier.notes}
                    </p>
                  )}
                </div>

                {/* Badge actif/inactif */}
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    supplier.is_active
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {supplier.is_active ? "Actif" : "Inactif"}
                </span>
              </div>

              {/* Actions */}
              {canManage && (
                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => navigate(`/fournisseurs/${supplier.id}/modifier`)}
                    className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
                  >
                    ✏️ Éditer
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(supplier)}
                      className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium"
                    >
                      🗑️
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}