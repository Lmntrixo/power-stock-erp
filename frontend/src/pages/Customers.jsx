import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Customers() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  // Owner + manager + cashier peuvent créer/consulter
  const canManage = ["owner", "manager", "cashier"].includes(user?.role);
  const canDelete = user?.role === "owner";

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiFetch("/customers");
        if (!cancelled) setCustomers(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  async function handleDelete(customer) {
    if (!confirm(`Supprimer le client "${customer.name}" ?`)) return;
    try {
      await apiFetch(`/customers/${customer.id}`, { method: "DELETE" });
      setCustomers(customers.filter((c) => c.id !== customer.id));
    } catch (err) {
      setError(err.message);
    }
  }

  // Filtre local (nom ou téléphone)
  const filtered = customers.filter((c) => {
    const term = search.trim().toLowerCase();
    return (
      !term ||
      c.name.toLowerCase().includes(term) ||
      (c.phone && c.phone.toLowerCase().includes(term))
    );
  });

  if (loading) return <div className="p-6 text-sm text-slate-500">Chargement...</div>;

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">Clients</h1>
        {canManage && (
          <button
            type="button"
            onClick={() => navigate("/clients/nouveau")}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
          >
            + Nouveau client
          </button>
        )}
      </div>

      {/* Recherche */}
      <input
        type="search"
        placeholder="🔍 Rechercher par nom ou téléphone..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm"
      />

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Liste vide */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <div className="text-4xl mb-2">👥</div>
          <p className="text-sm text-slate-500">
            {customers.length === 0 ? "Aucun client." : "Aucun résultat."}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((customer) => (
            <div key={customer.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-slate-900 text-sm truncate">
                    {customer.name}
                  </h2>
                  <div className="text-xs text-slate-500 mt-0.5 space-y-0.5">
                    {customer.phone && <div>📞 {customer.phone}</div>}
                    {customer.email && <div>✉️ {customer.email}</div>}
                    {customer.address && <div>📍 {customer.address}</div>}
                  </div>
                </div>

                {/* Badge crédit */}
                {customer.credit_limit != null && Number(customer.credit_limit) > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-blue-50 text-blue-700 whitespace-nowrap">
                    💳 {Number(customer.credit_limit).toLocaleString("fr-FR")} F
                  </span>
                )}
              </div>

              {/* Actions */}
              {canManage && (
                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => navigate(`/clients/${customer.id}/modifier`)}
                    className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
                  >
                    ✏️ Éditer
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(customer)}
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