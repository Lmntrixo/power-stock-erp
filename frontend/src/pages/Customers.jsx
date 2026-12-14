import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Plus,
  Search,
  Phone,
  Mail,
  MapPin,
  Pencil,
  Trash2,
  MessageCircle,
  Wallet,
  X,
  AlertCircle,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

// Normalise un numéro pour wa.me (ajoute 237 si numéro camerounais à 9 chiffres)
function formatWhatsAppPhone(phone) {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 9 && digits.startsWith("6")) {
    return `237${digits}`;
  }
  return digits;
}

export default function Customers() {
  const { user, enterprise } = useAuth();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState([]);
  const [unpaidByCustomer, setUnpaidByCustomer] = useState({});
  // Compte les ventes impayées laissées ouvertes sans client rattaché (client anonyme)
  const [anonymousUnpaid, setAnonymousUnpaid] = useState({ count: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [onlyDebtors, setOnlyDebtors] = useState(false);

  // Modale listant les factures impayées d'un client pour encaissement
  const [selectedDebtor, setSelectedDebtor] = useState(null);

  const canManage = ["owner", "manager", "cashier"].includes(user?.role);
  const canDelete = user?.role === "owner";

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        // Charge les clients et les ventes récentes en parallèle pour calculer les créances
        const [custData, salesData] = await Promise.all([
          apiFetch("/customers"),
          apiFetch("/sales?limit=500"),
        ]);

        if (cancelled) return;

        // Regroupe les ventes non soldées par customer_id (et isole les ventes anonymes)
        const debtMap = {};
        let anonCount = 0;
        let anonTotal = 0;

        for (const sale of salesData) {
          if (!["confirmed", "partially_paid"].includes(sale.status)) continue;

          const remaining = Number(sale.total_amount) - Number(sale.amount_paid);
          if (remaining <= 0) continue;

          // Si la vente a été laissée ouverte sans client, on la comptabilise pour le bandeau d'alerte
          if (!sale.customer_id) {
            anonCount += 1;
            anonTotal += remaining;
            continue;
          }

          if (!debtMap[sale.customer_id]) {
            debtMap[sale.customer_id] = { totalDebt: 0, sales: [] };
          }
          debtMap[sale.customer_id].totalDebt += remaining;
          debtMap[sale.customer_id].sales.push({ ...sale, remaining });
        }

        setCustomers(custData);
        setUnpaidByCustomer(debtMap);
        setAnonymousUnpaid({ count: anonCount, total: anonTotal });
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

  // Ouvre WhatsApp avec un message de relance personnalisé + liens vers les factures
  function sendWhatsAppReminder(customer, debtInfo) {
    const waPhone = formatWhatsAppPhone(customer.phone);
    if (!waPhone) {
      alert("Ce client n'a pas de numéro de téléphone enregistré.");
      return;
    }

    const lines = debtInfo.sales
      .slice(0, 5)
      .map(
        (s) =>
          `• Facture #${s.order_number} : *${s.remaining.toLocaleString(
            "fr-FR"
          )} XAF* (${window.location.origin}/facture/${s.id})`
      )
      .join("\n");

    const text = `Bonjour *${customer.name}*,\nSauf erreur de notre part, vous avez un solde en attente de *${debtInfo.totalDebt.toLocaleString(
      "fr-FR"
    )} XAF* chez *${enterprise?.name || "notre boutique"}* :\n\n${lines}\n\nMerci d'avance pour votre règlement.`;

    window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`, "_blank");
  }

  // Enrichit chaque client avec sa dette calculée
  const enrichedCustomers = customers.map((c) => {
    const debt = unpaidByCustomer[c.id] || { totalDebt: 0, sales: [] };
    return {
      ...c,
      totalDebt: debt.totalDebt,
      unpaidSales: debt.sales,
    };
  });

  const totalAllDebt = enrichedCustomers.reduce((sum, c) => sum + c.totalDebt, 0);
  const debtorsCount = enrichedCustomers.filter((c) => c.totalDebt > 0).length;

  const filtered = enrichedCustomers
    .filter((c) => {
      const term = search.trim().toLowerCase();
      const matchesSearch =
        !term ||
        c.name.toLowerCase().includes(term) ||
        (c.phone && c.phone.toLowerCase().includes(term));
      const matchesDebt = !onlyDebtors || c.totalDebt > 0;
      return matchesSearch && matchesDebt;
    })
    .sort((a, b) => (onlyDebtors ? b.totalDebt - a.totalDebt : 0));

  if (loading) return <div className="p-6 text-sm text-slate-500">Chargement...</div>;

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B] flex items-center gap-2">
          <Users className="w-5 h-5 text-[#00875A]" strokeWidth={1.75} />
          Clients & Crédits
        </h1>
        {canManage && (
          <button
            type="button"
            onClick={() => navigate("/clients/nouveau")}
            className="px-4 py-2 rounded-xl bg-[#00875A] hover:bg-[#047857] text-white text-sm font-medium inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouveau client
          </button>
        )}
      </div>

      {/* Résumé des créances clients */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-xs text-slate-500">Total crédits à recouvrer</div>
          <div className="font-display text-lg font-bold text-[#B42318] mt-1 tabular-nums">
            {totalAllDebt.toLocaleString("fr-FR")} XAF
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-xs text-slate-500">Clients avec crédit</div>
          <div className="font-display text-lg font-bold text-[#11201B] mt-1 tabular-nums">
            {debtorsCount}
          </div>
        </div>
      </div>

      {/* Alerte s'il reste des ventes impayées sans client rattaché */}
      {anonymousUnpaid.count > 0 && (
        <div
          onClick={() => navigate("/ventes")}
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[#8A4B08] text-xs flex items-center justify-between gap-2 cursor-pointer hover:bg-amber-100/70 transition"
        >
          <span>
            <strong>{anonymousUnpaid.count} vente(s) impayée(s)</strong> sans client rattaché (
            <strong className="tabular-nums">
              {anonymousUnpaid.total.toLocaleString("fr-FR")} XAF
            </strong>
            ).
          </span>
          <span className="font-semibold underline whitespace-nowrap">Voir dans Ventes →</span>
        </div>
      )}

      {/* Barre recherche + filtre crédits */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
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
        <button
          type="button"
          onClick={() => setOnlyDebtors((v) => !v)}
          className={`px-3.5 py-2 rounded-lg text-sm font-medium border inline-flex items-center gap-1.5 transition ${
            onlyDebtors
              ? "bg-amber-50 border-amber-300 text-[#8A4B08]"
              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <AlertCircle className="w-4 h-4" strokeWidth={1.75} />
          Crédits en cours ({debtorsCount})
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#B42318] text-sm">
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-slate-200 text-sm text-slate-500">
          {customers.length === 0 ? "Aucun client enregistré." : "Aucun résultat."}
        </div>
      ) : (
        <>
          {/* ==================== VUE DESKTOP : TABLEAU ==================== */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Client</th>
                  <th className="text-left px-4 py-2.5">Contact</th>
                  <th className="text-right px-4 py-2.5">Plafond</th>
                  <th className="text-right px-4 py-2.5">Crédit dû</th>
                  <th className="text-right px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((customer) => {
                  const limitExceeded =
                    customer.credit_limit != null &&
                    Number(customer.credit_limit) > 0 &&
                    customer.totalDebt > Number(customer.credit_limit);

                  return (
                    <tr key={customer.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-semibold text-[#11201B]">
                        {customer.name}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500 space-y-0.5">
                        {customer.phone && <div>{customer.phone}</div>}
                        {customer.email && <div>{customer.email}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs text-slate-500 tabular-nums">
                        {customer.credit_limit != null && Number(customer.credit_limit) > 0
                          ? `${Number(customer.credit_limit).toLocaleString("fr-FR")} F`
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {customer.totalDebt > 0 ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${
                              limitExceeded
                                ? "bg-red-50 text-[#B42318]"
                                : "bg-amber-50 text-[#8A4B08]"
                            }`}
                          >
                            {customer.totalDebt.toLocaleString("fr-FR")} F
                          </span>
                        ) : (
                          <span className="text-xs text-[#00875A] font-medium">0 F</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {customer.totalDebt > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  sendWhatsAppReminder(customer, {
                                    totalDebt: customer.totalDebt,
                                    sales: customer.unpaidSales,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#00875A] text-xs font-medium inline-flex items-center gap-1"
                                title="Relancer sur WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                                Relancer
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedDebtor(customer)}
                                className="px-2.5 py-1 rounded-lg bg-[#11201B] text-white text-xs font-medium inline-flex items-center gap-1"
                                title="Voir et encaisser les factures"
                              >
                                <Wallet className="w-3.5 h-3.5" strokeWidth={1.75} />
                                Encaisser
                              </button>
                            </>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => navigate(`/clients/${customer.id}/modifier`)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                              title="Modifier"
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          )}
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ==================== VUE MOBILE : CARTES ==================== */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((customer) => (
              <div
                key={customer.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold text-[#11201B] text-sm truncate">
                      {customer.name}
                    </h2>
                    <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                      {customer.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3" strokeWidth={1.75} />
                          {customer.phone}
                        </div>
                      )}
                      {customer.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3 h-3" strokeWidth={1.75} />
                          {customer.email}
                        </div>
                      )}
                      {customer.address && (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3 h-3" strokeWidth={1.75} />
                          {customer.address}
                        </div>
                      )}
                    </div>
                  </div>

                  {customer.totalDebt > 0 ? (
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-50 text-[#8A4B08] whitespace-nowrap tabular-nums">
                      Dû : {customer.totalDebt.toLocaleString("fr-FR")} F
                    </span>
                  ) : (
                    customer.credit_limit != null &&
                    Number(customer.credit_limit) > 0 && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-blue-50 text-[#1D4ED8] whitespace-nowrap tabular-nums">
                        Max {Number(customer.credit_limit).toLocaleString("fr-FR")} F
                      </span>
                    )
                  )}
                </div>

                {customer.totalDebt > 0 && (
                  <div className="flex gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        sendWhatsAppReminder(customer, {
                          totalDebt: customer.totalDebt,
                          sales: customer.unpaidSales,
                        })
                      }
                      className="flex-1 py-2 rounded-lg bg-[#00875A] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Relancer WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedDebtor(customer)}
                      className="flex-1 py-2 rounded-lg bg-[#11201B] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <Wallet className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Encaisser ({customer.unpaidSales.length})
                    </button>
                  </div>
                )}

                {canManage && (
                  <div className="flex gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => navigate(`/clients/${customer.id}/modifier`)}
                      className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Éditer
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(customer)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#B42318] text-xs font-medium"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* ==================== MODALE : FACTURES IMPAYÉES DU CLIENT ==================== */}
      {selectedDebtor && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="font-display font-bold text-base text-[#11201B]">
                  Factures impayées — {selectedDebtor.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Total dû :{" "}
                  <strong className="text-[#B42318] tabular-nums">
                    {selectedDebtor.totalDebt.toLocaleString("fr-FR")} XAF
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDebtor(null)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-600"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {selectedDebtor.unpaidSales.map((s) => (
                <div
                  key={s.id}
                  onClick={() => navigate(`/ventes/${s.id}`)}
                  className="p-3 rounded-xl border border-slate-200 hover:border-[#00875A] cursor-pointer flex items-center justify-between gap-2 transition"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-[#11201B]">
                      #{s.order_number}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {s.confirmed_at
                        ? new Date(s.confirmed_at).toLocaleDateString("fr-FR")
                        : "—"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-sm text-[#B42318] tabular-nums">
                      Reste : {s.remaining.toLocaleString("fr-FR")} F
                    </div>
                    <div className="text-[11px] text-[#00875A] font-medium">
                      Ouvrir pour encaisser →
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                sendWhatsAppReminder(selectedDebtor, {
                  totalDebt: selectedDebtor.totalDebt,
                  sales: selectedDebtor.unpaidSales,
                })
              }
              className="w-full py-2.5 rounded-xl bg-[#00875A] hover:bg-[#047857] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
              Relancer sur WhatsApp
            </button>
          </div>
        </div>
      )}
    </div>
  );
}