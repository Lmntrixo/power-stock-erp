import { useEffect, useState } from "react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";
import { formatXAF } from "../utils/format";

export default function Expenses() {
  const { user, activeShopId } = useAuth();
  const [expenses, setExpenses] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ category: "other", amount: "", note: "" });
  // CORRIGE : ajout du filtre par catégorie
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

  // CORRIGE : ajout de la suppression d'une dépense (owner uniquement)
  async function handleDelete(expenseId) {
    if (!confirm("Supprimer cette dépense ?")) return;
    try {
      await apiFetch(`/expenses/${expenseId}`, { method: "DELETE" });
      setExpenses(expenses.filter((e) => e.id !== expenseId));
    } catch (err) {
      alert(err.message);
    }
  }

  // CORRIGE : vérifie aussi getFullYear() pour ne pas additionner les années précédentes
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
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Dépenses</h1>
        <div className="flex items-center gap-2">
          {/* CORRIGE : filtre par catégorie */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 border rounded-lg text-sm bg-white"
          >
            <option value="">Toutes catégories</option>
            <option value="rent">Loyer</option>
            <option value="transport">Transport</option>
            <option value="salary">Salaire</option>
            <option value="electricity">Électricité</option>
            <option value="other">Autre</option>
          </select>
          <button
            onClick={() => setShowForm(true)}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium"
          >
            + Nouvelle dépense
          </button>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
        Total ce mois-ci : <strong>{formatXAF(totalMonth)}</strong>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border p-4 space-y-3">
          <h2 className="font-semibold text-sm">Enregistrer une dépense</h2>
          {error && <div className="p-2 bg-red-50 text-red-700 text-sm rounded">{error}</div>}
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Catégorie</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
              >
                <option value="rent">Loyer</option>
                <option value="transport">Transport</option>
                <option value="salary">Salaire</option>
                <option value="electricity">Électricité</option>
                <option value="other">Autre</option>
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
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">Note (optionnel)</label>
              <input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <div className="md:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
                Annuler
              </button>
              <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg disabled:opacity-50">
                {loading ? "Enregistrement..." : "Enregistrer"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-4 py-2">Date</th>
              <th className="text-left px-4 py-2">Catégorie</th>
              <th className="text-left px-4 py-2">Note</th>
              <th className="text-right px-4 py-2">Montant</th>
              {user?.role === "owner" && <th className="text-right px-4 py-2">Action</th>}
            </tr>
          </thead>
          <tbody>
            {filteredExpenses.map((e) => (
              <tr key={e.id} className="border-t">
                <td className="px-4 py-2">{new Date(e.spent_at).toLocaleDateString("fr-FR")}</td>
                <td className="px-4 py-2 capitalize">{e.category}</td>
                <td className="px-4 py-2 text-slate-500">{e.note || "—"}</td>
                <td className="px-4 py-2 text-right font-medium text-red-600">
                  {formatXAF(e.amount)}
                </td>
                {/* CORRIGE : bouton supprimer pour owner */}
                {user?.role === "owner" && (
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(e.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      🗑️
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {filteredExpenses.length === 0 && (
          <div className="text-center py-8 text-sm text-slate-500">Aucune dépense enregistrée.</div>
        )}
      </div>
    </div>
  );
}