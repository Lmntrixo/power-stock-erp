import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";
import { formatXAF } from "../utils/format";

// Libellés français des catégories de dépenses
const CATEGORY_LABELS = {
  rent: "Loyer",
  transport: "Transport",
  salary: "Salaire",
  electricity: "Électricité",
  other: "Autre",
};

export default function Expenses() {
  const { user, activeShopId } = useAuth();
  const [expenses, setExpenses] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ category: "other", amount: "", note: "" });
  const [selectedCategory, setSelectedCategory] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!activeShopId) return;
    apiFetch(`/expenses?shop_id=${activeShopId}`).then(setExpenses).catch(console.error);
  }, [activeShopId]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const created = await apiFetch("/expenses", {
        method: "POST",
        body: JSON.stringify({
          shop_id: activeShopId,
          category: form.category,
          amount: Number(form.amount),
          note: form.note || null,
        }),
      });
      setExpenses([created, ...expenses]);
      setForm({ category: "other", amount: "", note: "" });
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(expenseId) {
    if (!confirm("Supprimer cette dépense ?")) return;
    try {
      await apiFetch(`/expenses/${expenseId}`, { method: "DELETE" });
      setExpenses(expenses.filter((e) => e.id !== expenseId));
    } catch (err) {
      alert(err.message);
    }
  }

  const now = new Date();
  const totalMonth = expenses
    .filter((e) => {
      const d = new Date(e.spent_at);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    })
    .reduce((sum, e) => sum + Number(e.amount), 0);

  const filteredExpenses = selectedCategory
    ? expenses.filter((e) => e.category === selectedCategory)
    : expenses;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Dépenses</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          >
            <option value="">Toutes catégories</option>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-lg text-sm font-medium transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouvelle dépense
          </button>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-[#1D4ED8]">
        Total ce mois-ci : <strong className="tabular-nums">{formatXAF(totalMonth)}</strong>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="font-display font-semibold text-sm text-[#11201B]">
            Enregistrer une dépense
          </h2>
          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-[#B42318] text-sm rounded-lg">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Catégorie</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
              >
                {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Montant (XAF)</label>
              <input
                type="number"
                required
                min="0"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Note (optionnel)</label>
              <input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div className="md:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-sm bg-[#00875A] hover:bg-[#047857] text-white rounded-lg disabled:opacity-50"
              >
                {loading ? "Enregistrement..." : "Enregistrer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Vue Mobile : cartes */}
      <div className="md:hidden space-y-2.5">
        {filteredExpenses.map((e) => (
          <div
            key={e.id}
            className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#11201B]">
                {CATEGORY_LABELS[e.category] || e.category}
              </span>
              <span className="font-bold text-sm text-[#B42318] tabular-nums">
                {formatXAF(e.amount)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {new Date(e.spent_at).toLocaleDateString("fr-FR")}
                {e.note ? ` · ${e.note}` : ""}
              </span>
              {user?.role === "owner" && (
                <button
                  type="button"
                  onClick={() => handleDelete(e.id)}
                  className="p-1 text-[#B42318] hover:bg-red-50 rounded"
                  aria-label="Supprimer la dépense"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        ))}
        {filteredExpenses.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 text-center py-8 text-sm text-slate-500">
            Aucune dépense enregistrée.
          </div>
        )}
      </div>

      {/* Vue Ordinateur : tableau */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-4 py-2.5">Date</th>
              <th className="text-left px-4 py-2.5">Catégorie</th>
              <th className="text-left px-4 py-2.5">Note</th>
              <th className="text-right px-4 py-2.5">Montant</th>
              {user?.role === "owner" && <th className="text-right px-4 py-2.5">Action</th>}
            </tr>
          </thead>
          <tbody>
            {filteredExpenses.map((e) => (
              <tr key={e.id} className="border-t border-slate-100">
                <td className="px-4 py-2.5">
                  {new Date(e.spent_at).toLocaleDateString("fr-FR")}
                </td>
                <td className="px-4 py-2.5 font-medium text-[#11201B]">
                  {CATEGORY_LABELS[e.category] || e.category}
                </td>
                <td className="px-4 py-2.5 text-slate-500">{e.note || "—"}</td>
                <td className="px-4 py-2.5 text-right font-medium text-[#B42318] tabular-nums">
                  {formatXAF(e.amount)}
                </td>
                {user?.role === "owner" && (
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(e.id)}
                      className="inline-flex items-center justify-center p-1.5 text-[#B42318] hover:bg-red-50 rounded-lg"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {filteredExpenses.length === 0 && (
          <div className="text-center py-8 text-sm text-slate-500">
            Aucune dépense enregistrée.
          </div>
        )}
      </div>
    </div>
  );
}