import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Truck, Phone, Mail, MapPin, Pencil, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Suppliers() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const canDelete = user?.role === "owner";
  const canManage = user?.role === "owner" || user?.role === "manager";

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
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleDelete(supplier) {
    if (!confirm(`Supprimer le fournisseur "${supplier.name}" ?`)) return;
    try {
      await apiFetch(`/suppliers/${supplier.id}`, { method: "DELETE" });
      setSuppliers(suppliers.filter((s) => s.id !== supplier.id));
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Chargement...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Fournisseurs</h1>
        {canManage && (
          <button
            type="button"
            onClick={() => navigate("/fournisseurs/nouveau")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00875A] hover:bg-[#047857] text-white text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouveau
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#B42318] text-sm">
          {error}
        </div>
      )}

      {suppliers.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200 space-y-2">
          <Truck className="w-8 h-8 text-slate-300 mx-auto" strokeWidth={1.75} />
          <p className="text-sm text-slate-500">Aucun fournisseur.</p>
          {canManage && (
            <button
              type="button"
              onClick={() => navigate("/fournisseurs/nouveau")}
              className="mt-2 text-sm text-[#00875A] hover:underline font-medium"
            >
              Créer le premier fournisseur
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Vue Mobile : cartes */}
          <div className="md:hidden space-y-2.5">
            {suppliers.map((supplier) => (
              <div
                key={supplier.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold text-[#11201B] text-sm truncate">
                      {supplier.name}
                    </h2>
                    <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                      {supplier.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5" strokeWidth={1.75} />
                          {supplier.phone}
                        </div>
                      )}
                      {supplier.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" strokeWidth={1.75} />
                          {supplier.email}
                        </div>
                      )}
                      {supplier.address && (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" strokeWidth={1.75} />
                          {supplier.address}
                        </div>
                      )}
                    </div>
                    {supplier.notes && (
                      <p className="text-xs text-slate-400 mt-1 italic truncate">
                        {supplier.notes}
                      </p>
                    )}
                  </div>

                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      supplier.is_active
                        ? "bg-emerald-50 text-[#00875A]"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {supplier.is_active ? "Actif" : "Inactif"}
                  </span>
                </div>

                {canManage && (
                  <div className="flex gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => navigate(`/fournisseurs/${supplier.id}/modifier`)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#11201B] text-xs font-medium"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Modifier
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(supplier)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#B42318]"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Vue Ordinateur : tableau */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Fournisseur</th>
                  <th className="text-left px-4 py-2.5">Téléphone</th>
                  <th className="text-left px-4 py-2.5">Adresse</th>
                  <th className="text-center px-4 py-2.5">Statut</th>
                  {canManage && <th className="text-right px-4 py-2.5">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => (
                  <tr key={supplier.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-[#11201B]">
                      {supplier.name}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{supplier.phone || "—"}</td>
                    <td className="px-4 py-2.5 text-slate-500">{supplier.address || "—"}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          supplier.is_active
                            ? "bg-emerald-50 text-[#00875A]"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {supplier.is_active ? "Actif" : "Inactif"}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/fournisseurs/${supplier.id}/modifier`)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                            title="Modifier"
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(supplier)}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#B42318]"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}