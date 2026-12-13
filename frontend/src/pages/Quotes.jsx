import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Phone, Printer, Share2, CheckCircle2, ShoppingCart } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Quotes() {
  const { activeShopId, activeShop, enterprise } = useAuth();
  const [quotes, setQuotes] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedQuote, setSelectedQuote] = useState(null);
  const navigate = useNavigate();

  const loadQuotes = () => {
    if (!activeShopId) return;
    Promise.all([
      apiFetch(`/quotes?shop_id=${activeShopId}`),
      apiFetch("/customers"),
    ])
      .then(([q, c]) => {
        setQuotes(q);
        setCustomers(c);
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadQuotes();
  }, [activeShopId]);

  const getCustomerName = (quote) => {
    if (quote.customer_name) return quote.customer_name;
    if (!quote.customer_id) return "Client anonyme";
    const c = customers.find((cust) => cust.id === quote.customer_id);
    return c ? c.name : "Client inconnu";
  };

  const filteredQuotes = quotes.filter((q) => {
    const term = search.toLowerCase();
    const name = getCustomerName(q).toLowerCase();
    return q.quote_number.toLowerCase().includes(term) || name.includes(term);
  });

  async function updateStatus(quoteId, newStatus) {
    try {
      await apiFetch(`/quotes/${quoteId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      loadQuotes();
      if (selectedQuote && selectedQuote.id === quoteId) {
        setSelectedQuote({ ...selectedQuote, status: newStatus });
      }
    } catch (err) {
      alert(err.message);
    }
  }

  function handleConvert(quote) {
    if (quote.status !== "accepted") return;
    navigate("/caisse", {
      state: {
        quoteId: quote.id,
        quoteItems: quote.items,
        customerId: quote.customer_id,
        quoteNumber: quote.quote_number,
      },
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Devis</h1>

        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:flex-initial">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
            <input
              type="search"
              placeholder="Rechercher par N° ou client..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full md:w-64 pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
            />
          </div>

          <button
            type="button"
            onClick={() => navigate("/proformas/nouveau")}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-lg text-sm font-medium whitespace-nowrap transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouveau devis
          </button>
        </div>
      </div>

      {/* Vue Mobile : cartes */}
      <div className="md:hidden space-y-2.5">
        {filteredQuotes.map((q) => (
          <div
            key={q.id}
            onClick={() => setSelectedQuote(q)}
            className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2 active:bg-slate-50 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#11201B]">
                #{q.quote_number}
              </span>
              {getStatusBadgeHTML(q.status)}
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-700 truncate">{getCustomerName(q)}</span>
              <span className="font-bold text-[#11201B] tabular-nums">
                {Number(q.total_amount).toLocaleString("fr-FR")} XAF
              </span>
            </div>
          </div>
        ))}
        {filteredQuotes.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 text-center py-8 text-sm text-slate-500">
            Aucun devis trouvé
          </div>
        )}
      </div>

      {/* Vue Ordinateur : tableau */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5 text-left">N°</th>
              <th className="px-4 py-2.5 text-left">Client</th>
              <th className="px-4 py-2.5 text-right">Total</th>
              <th className="px-4 py-2.5 text-center">Statut</th>
            </tr>
          </thead>
          <tbody>
            {filteredQuotes.map((q) => (
              <tr
                key={q.id}
                onClick={() => setSelectedQuote(q)}
                className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer transition"
              >
                <td className="px-4 py-3 font-mono text-xs">{q.quote_number}</td>
                <td className="px-4 py-3">{getCustomerName(q)}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums">
                  {Number(q.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-3 text-center">{getStatusBadgeHTML(q.status)}</td>
              </tr>
            ))}
            {filteredQuotes.length === 0 && (
              <tr>
                <td colSpan="4" className="text-center py-6 text-slate-500">
                  Aucun devis trouvé
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selectedQuote && (
        <QuoteDetailModal
          quote={selectedQuote}
          enterprise={enterprise}
          activeShop={activeShop}
          onClose={() => setSelectedQuote(null)}
          onUpdateStatus={updateStatus}
          onConvert={handleConvert}
        />
      )}
    </div>
  );
}

// ============================================================
// MODALE DE DÉTAIL DU DEVIS
// ============================================================
function QuoteDetailModal({ quote, enterprise, activeShop, onClose, onUpdateStatus, onConvert }) {
  const [showWhatsAppConfirm, setShowWhatsAppConfirm] = useState(false);

  const isExpired =
    quote.status === "expired" ||
    (quote.valid_until && new Date(quote.valid_until) < new Date());

  const sendWhatsApp = () => {
    const text = `Bonjour, voici votre devis *${quote.quote_number}* de la part de ${
      enterprise?.name || "notre boutique"
    }.\nMontant Total : *${Number(quote.total_amount).toLocaleString("fr-FR")} XAF*.\nMerci.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");

    if (quote.status === "draft") {
      onUpdateStatus(quote.id, "sent");
    }
    setShowWhatsAppConfirm(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="print-area bg-white rounded-2xl p-6 sm:p-8 max-w-2xl w-full space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between border-b-2 border-slate-200 pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold uppercase text-[#11201B]">
              {enterprise?.name || "MON ENTREPRISE"}
            </h1>
            <p className="text-sm font-semibold text-slate-700">
              {activeShop?.name} {activeShop?.ville ? `- ${activeShop.ville}` : ""}
            </p>
            {activeShop?.phone_number && (
              <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                <Phone className="w-3 h-3" strokeWidth={1.75} />
                {activeShop.phone_number}
              </p>
            )}
          </div>
          <div className="text-right">
            <h2 className="font-display text-xl font-bold text-[#00875A] uppercase">Devis</h2>
            <p className="font-mono font-bold">#{quote.quote_number}</p>
            <p className="text-xs text-slate-500">
              {new Date(quote.created_at).toLocaleDateString("fr-FR")}
            </p>
            {quote.valid_until && (
              <p
                className={`text-xs font-medium ${
                  isExpired ? "text-[#B42318]" : "text-[#8A4B08]"
                }`}
              >
                Valable jusqu'au : {new Date(quote.valid_until).toLocaleDateString("fr-FR")}
              </p>
            )}
            <div className="mt-2 text-right">{getStatusBadgeHTML(quote.status)}</div>
          </div>
        </div>

        <div>
          <p className="text-xs text-slate-400 uppercase font-bold">Client</p>
          <p className="font-semibold text-[#11201B]">
            {quote.customer_name || "Client passage"}
          </p>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-left text-xs text-slate-500 uppercase">
              <th className="py-2">Désignation</th>
              <th className="py-2 text-center">Qté</th>
              <th className="py-2 text-right">P.U.</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {quote.items?.map((item) => (
              <tr key={item.id}>
                <td className="py-2">{item.label}</td>
                <td className="py-2 text-center tabular-nums">{Number(item.quantity)}</td>
                <td className="py-2 text-right tabular-nums">
                  {Number(item.unit_price).toLocaleString("fr-FR")}
                </td>
                <td className="py-2 text-right font-medium tabular-nums">
                  {Number(item.line_total).toLocaleString("fr-FR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-right text-lg font-bold text-[#11201B] border-t pt-3 tabular-nums">
          TOTAL : {Number(quote.total_amount).toLocaleString("fr-FR")} XAF
        </div>

        <div className="flex flex-wrap gap-2 no-print pt-4 border-t">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 py-2 px-4 bg-slate-100 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-200"
          >
            <Printer className="w-4 h-4" strokeWidth={1.75} />
            Imprimer
          </button>

          {quote.status === "draft" && (
            <button
              type="button"
              onClick={() => setShowWhatsAppConfirm(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 bg-[#00875A] text-white rounded-xl text-sm font-medium hover:bg-[#047857]"
            >
              <Share2 className="w-4 h-4" strokeWidth={1.75} />
              Envoyer sur WhatsApp
            </button>
          )}

          {quote.status === "sent" && (
            <button
              type="button"
              onClick={() => onUpdateStatus(quote.id, "accepted")}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 bg-[#00875A] text-white rounded-xl text-sm font-medium hover:bg-[#047857]"
            >
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
              Marquer comme Accepté
            </button>
          )}

          {quote.status === "accepted" && (
            <button
              type="button"
              onClick={() => onConvert(quote)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 bg-[#00875A] text-white rounded-xl text-sm font-bold hover:opacity-95"
            >
              <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
              Convertir en vente
            </button>
          )}

          {quote.status === "converted" && (
            <div className="flex-1 py-2 bg-slate-100 text-slate-500 rounded-xl text-sm font-medium text-center">
              Déjà converti en vente
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="py-2 px-4 bg-slate-200 text-slate-700 rounded-xl text-sm font-medium"
          >
            Fermer
          </button>
        </div>
      </div>

      {showWhatsAppConfirm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4">
            <h3 className="font-display font-bold text-lg text-[#11201B]">Envoi WhatsApp</h3>
            <p className="text-sm text-slate-600">
              Voulez-vous ouvrir WhatsApp pour envoyer le devis{" "}
              <strong>{quote.quote_number}</strong> au client ?
            </p>
            <p className="text-xs text-slate-500">
              Le statut du devis passera automatiquement à « Envoyé ».
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowWhatsAppConfirm(false)}
                className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={sendWhatsApp}
                className="flex-1 py-2 bg-[#00875A] text-white rounded-lg text-sm font-bold"
              >
                Ouvrir WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getStatusBadgeHTML(status) {
  const styles = {
    draft: "bg-slate-100 text-slate-700",
    sent: "bg-blue-50 text-[#1D4ED8]",
    accepted: "bg-emerald-50 text-[#00875A]",
    converted: "bg-purple-50 text-purple-700",
    expired: "bg-red-50 text-[#B42318]",
  };
  const labels = {
    draft: "Brouillon",
    sent: "Envoyé",
    accepted: "Accepté",
    converted: "Converti",
    expired: "Expiré",
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${styles[status] || styles.draft}`}>
      {labels[status] || status}
    </span>
  );
}