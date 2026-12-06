import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

// Labels et couleurs des badges pour les 3 rôles
const ROLE_LABELS = {
  owner: "Propriétaire",
  manager: "Manager",
  cashier: "Caissier",
};
const ROLE_BADGES = {
  owner: "bg-purple-100 text-purple-700",
  manager: "bg-blue-100 text-blue-700",
  cashier: "bg-slate-100 text-slate-700",
};

export default function Team() {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Quand non-null, ouvre le modal de gestion des boutiques pour cet user
  const [shopsModalUser, setShopsModalUser] = useState(null);

  // Seul l'owner peut créer/désactiver des users (RBAC backend)
  const canManage = currentUser?.role === "owner";

  // Chargement initial
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await apiFetch("/users");
        if (!cancelled) setUsers(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  // Désactivation (soft delete côté backend via DELETE /users?user_id=xxx)
  async function handleDeactivate(user) {
    if (user.id === currentUser.id) {
      alert("Vous ne pouvez pas désactiver votre propre compte.");
      return;
    }
    if (!confirm(`Désactiver le compte de "${user.name}" ?\n\nIl ne pourra plus se connecter, mais son historique (ventes, mouvements) reste intact.`)) return;

    try {
      await apiFetch(`/users?user_id=${user.id}`, { method: "DELETE" });
      // Mise à jour optimiste : retire le user de la liste
      setUsers(users.filter((u) => u.id !== user.id));
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="p-6 text-sm text-slate-500">Chargement...</div>;

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">Équipe</h1>
        {canManage && (
          <button
            type="button"
            onClick={() => navigate("/equipe/nouveau")}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
          >
            + Nouvel utilisateur
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Liste vide */}
      {users.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
          <div className="text-4xl mb-2">👥</div>
          <p className="text-sm text-slate-500">Aucun utilisateur.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {users.map((user) => (
            <div key={user.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-slate-900 text-sm truncate">
                    {user.name}
                    {user.id === currentUser.id && (
                      <span className="ml-1.5 text-xs text-slate-400 font-normal">(vous)</span>
                    )}
                  </h2>
                  <div className="text-xs text-slate-500 mt-0.5 space-y-0.5">
                    {user.phone && <div>📞 {user.phone}</div>}
                    {user.email && <div>✉️ {user.email}</div>}
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_BADGES[user.role]}`}>
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              </div>

              {/* Actions (owner seulement) */}
              {canManage && (
                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShopsModalUser(user)}
                    className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
                  >
                    🏪 Gérer les boutiques
                  </button>
                  {user.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => handleDeactivate(user)}
                      className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium"
                    >
                      Désactiver
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal gestion des boutiques */}
      {shopsModalUser && (
        <UserShopsModal
          user={shopsModalUser}
          onClose={() => setShopsModalUser(null)}
        />
      )}
    </div>
  );
}

// ============================================================
// Modal : cocher les boutiques où un user peut travailler
// ============================================================
function UserShopsModal({ user, onClose }) {
  const [allShops, setAllShops] = useState([]);
  const [assignedIds, setAssignedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null); // id de la shop en cours de toggle

  // Charge toutes les boutiques + celles déjà assignées à cet user
  useEffect(() => {
    async function load() {
      try {
        const [shops, userShops] = await Promise.all([
          apiFetch("/shops"),
          apiFetch(`/users/${user.id}/shops`),
        ]);
        setAllShops(shops);
        setAssignedIds(new Set(userShops.map((s) => s.id)));
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user.id]);

  // Toggle : POST pour assigner, DELETE pour retirer
  async function toggleShop(shop) {
    setSavingId(shop.id);
    setError("");
    const isAssigned = assignedIds.has(shop.id);
    try {
      if (isAssigned) {
        await apiFetch(`/users/${user.id}/shops/${shop.id}`, { method: "DELETE" });
        const next = new Set(assignedIds);
        next.delete(shop.id);
        setAssignedIds(next);
      } else {
        await apiFetch(`/users/${user.id}/shops/${shop.id}`, { method: "POST" });
        const next = new Set(assignedIds);
        next.add(shop.id);
        setAssignedIds(next);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-bold">Boutiques de {user.name}</h2>
          <button onClick={onClose} className="text-2xl text-slate-500 leading-none">✕</button>
        </div>

        <p className="text-xs text-slate-500">
          Cochez les boutiques où cet utilisateur peut travailler. Un caissier ne voit que les boutiques cochées.
        </p>

        {error && <div className="p-2 bg-red-50 text-red-700 text-xs rounded">{error}</div>}

        {loading ? (
          <div className="text-center py-4 text-sm text-slate-500">Chargement...</div>
        ) : allShops.length === 0 ? (
          <div className="text-center py-4 text-sm text-slate-500">
            Aucune boutique dans l'entreprise.
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {allShops.map((shop) => {
              const isAssigned = assignedIds.has(shop.id);
              const isSaving = savingId === shop.id;
              return (
                <label
                  key={shop.id}
                  className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${
                    isAssigned
                      ? "bg-emerald-50 border-emerald-300"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  } ${isSaving ? "opacity-50" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={isAssigned}
                    onChange={() => toggleShop(shop)}
                    disabled={isSaving}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  <div className="flex-1">
                    <div className="font-medium text-sm">{shop.name}</div>
                    <div className="text-xs text-slate-500">{shop.ville || shop.city}</div>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium"
          >
            Terminer
          </button>
        </div>
      </div>
    </div>
  );
}