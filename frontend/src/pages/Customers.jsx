import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Search,
  Users,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Pencil,
  Trash2,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Customers() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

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
    return () => {
      cancelled = true;
    };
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
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Clients</h1>
        {canManage && (
          <button
            type="button"
            onClick={() => navigate("/clients/nouveau")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00875A] hover:bg-[#047857] text-white text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouveau client
          </button>
        )}
      </div>

      <div className="relative">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
          strokeWidth={1.75}
        />
        <input
          type="search"
          placeholder="Rechercher par nom ou téléphone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
        />
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#B42318] text-sm">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200 space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto" strokeWidth={1.75} />
          <p className="text-sm text-slate-500">
            {customers.length === 0 ? "Aucun client." : "Aucun résultat."}
          </p>
        </div>
      ) : (
        <>
          {/* Vue Mobile : cartes */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((customer) => (
              <div
                key={customer.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold text-[#11201B] text-sm truncate">
                      {customer.name}
                    </h2>
                    <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                      {customer.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5" strokeWidth={1.75} />
                          {customer.phone}
                        </div>
                      )}
                      {customer.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" strokeWidth={1.75} />
                          {customer.email}
                        </div>
                      )}
                      {customer.address && (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" strokeWidth={1.75} />
                          {customer.address}
                        </div>
                      )}
                    </div>
                  </div>

                  {customer.credit_limit != null && Number(customer.credit_limit) > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium bg-blue-50 text-[#1D4ED8] whitespace-nowrap tabular-nums">
                      <CreditCard className="w-3 h-3" strokeWidth={1.75} />
                      {Number(customer.credit_limit).toLocaleString("fr-FR")} F
                    </span>
                  )}
                </div>

                {canManage && (
                  <div className="flex gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => navigate(`/clients/${customer.id}/modifier`)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#11201B] text-xs font-medium"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Modifier
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(customer)}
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
                  <th className="text-left px-4 py-2.5">Nom</th>
                  <th className="text-left px-4 py-2.5">Téléphone</th>
                  <th className="text-left px-4 py-2.5">Adresse</th>
                  <th className="text-right px-4 py-2.5">Plafond crédit</th>
                  {canManage && <th className="text-right px-4 py-2.5">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((customer) => (
                  <tr key={customer.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-[#11201B]">{customer.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{customer.phone || "—"}</td>
                    <td className="px-4 py-2.5 text-slate-500">{customer.address || "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#1D4ED8] font-medium">
                      {customer.credit_limit != null && Number(customer.credit_limit) > 0
                        ? `${Number(customer.credit_limit).toLocaleString("fr-FR")} F`
                        : "—"}
                    </td>
                    {canManage && (
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/clients/${customer.id}/modifier`)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                            title="Modifier"
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(customer)}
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