import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Quotes() {
  const { activeShopId, activeShop, enterprise } = useAuth();
  const [quotes, setQuotes] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedQuote, setSelectedQuote] = useState(null); // Pour la modale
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

  // ✅ Changement de statut générique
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

  // ✅ Préparation du panier
  function handleConvert(quote) {
    if (quote.status !== "accepted") return;
    navigate("/caisse", {
      state: {
        quoteId: quote.id,
        quoteItems: quote.items,
        customerId: quote.customer_id,
        quoteNumber: quote.quote_number
      }
    });
  }

  const getStatusBadge = (status) => {
    const styles = {
      draft: "bg-slate-100 text-slate-700",
      sent: "bg-blue-100 text-blue-700",
      accepted: "bg-emerald-100 text-emerald-700",
      converted: "bg-purple-100 text-purple-700",
      expired: "bg-red-100 text-red-700",
    };
    const labels = { draft: "Brouillon", sent: "Envoyé", accepted: "Accepté", converted: "Converti", expired: "Expiré" };
    return (
      <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${styles[status] || styles.draft}`}>
        {labels[status] || status}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <h1 className="text-lg font-bold">Proformas (Devis)</h1>
        
        <input
          type="search"
          placeholder="Rechercher par N° ou Client..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 border rounded-lg text-sm w-full md:w-64"
        />
        
        <button
          onClick={() => navigate("/proformas/nouveau")}
          className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium whitespace-nowrap"
        >
          + Nouveau Devis
        </button>
      </div>

      <div className="bg-white rounded-xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2 text-left">N°</th>
              <th className="px-4 py-2 text-left">Client</th>
              <th className="px-4 py-2 text-right">Total</th>
              <th className="px-4 py-2 text-center">Statut</th>
            </tr>
          </thead>
          <tbody>
            {filteredQuotes.map((q) => (
              <tr 
                key={q.id} 
                onClick={() => setSelectedQuote(q)}
                className="border-t hover:bg-slate-50 cursor-pointer transition"
              >
                <td className="px-4 py-3 font-mono text-xs">{q.quote_number}</td>
                <td className="px-4 py-3">{getCustomerName(q)}</td>
                <td className="px-4 py-3 text-right font-bold">
                  {Number(q.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-3 text-center">
                  {getStatusBadge(q.status)}
                </td>
              </tr>
            ))}
            {filteredQuotes.length === 0 && (
              <tr>
                <td colSpan="4" className="text-center py-6 text-slate-500">Aucun devis trouvé</td>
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
// MODALE DE DÉTAIL (Remplace l'ancienne modale d'impression)
// ============================================================
function QuoteDetailModal({ quote, enterprise, activeShop, onClose, onUpdateStatus, onConvert }) {
  const [showWhatsAppConfirm, setShowWhatsAppConfirm] = useState(false);

  const sendWhatsApp = () => {
    const text = `Bonjour, voici votre devis *${quote.quote_number}* de la part de ${enterprise?.name || "notre boutique"}.\nMontant Total : *${Number(quote.total_amount).toLocaleString("fr-FR")} XAF*.\nMerci.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    
    // Si c'était un brouillon, on passe automatiquement en "Envoyé"
    if (quote.status === "draft") {
      onUpdateStatus(quote.id, "sent");
    }
    setShowWhatsAppConfirm(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="print-area bg-white rounded-2xl p-8 max-w-2xl w-full space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        
        {/* En-tête du devis */}
        <div className="flex justify-between border-b-2 border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-black uppercase text-slate-900">
              {enterprise?.name || "MON ENTREPRISE"}
            </h1>
            <p className="text-sm font-semibold">{activeShop?.name} - {activeShop?.ville}</p>
            <p className="text-xs text-slate-500">📞 {activeShop?.phone_number || ""}</p>
          </div>
          <div className="text-right">
            <h2 className="text-xl font-bold text-slate-400 uppercase">Devis / Proforma</h2>
            <p className="font-mono font-bold">#{quote.quote_number}</p>
            <p className="text-xs text-slate-500">{new Date(quote.created_at).toLocaleDateString("fr-FR")}</p>
            {quote.valid_until && (
              <p className="text-xs text-red-500 font-medium">Valable jusqu'au : {new Date(quote.valid_until).toLocaleDateString("fr-FR")}</p>
            )}
            <div className="mt-2 text-right">{getStatusBadgeHTML(quote.status)}</div>
          </div>
        </div>

        <div>
          <p className="text-xs text-slate-400 uppercase font-bold">Client</p>
          <p className="font-semibold text-slate-800">{quote.customer_name || "Client passage"}</p>
        </div>

        {/* Lignes du devis */}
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
                <td className="py-2 text-center">{Number(item.quantity)}</td>
                <td className="py-2 text-right">{Number(item.unit_price).toLocaleString("fr-FR")}</td>
                <td className="py-2 text-right font-medium">{Number(item.line_total).toLocaleString("fr-FR")}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-right text-lg font-black border-t pt-3">
          TOTAL: {Number(quote.total_amount).toLocaleString("fr-FR")} XAF
        </div>

        {/* Actions selon le statut */}
        <div className="flex gap-2 no-print pt-4 border-t">
          <button onClick={() => window.print()} className="py-2 px-4 bg-slate-100 text-slate-700 rounded-xl text-sm font-medium">
            🖨️ Imprimer
          </button>

          {quote.status === "draft" && (
            <button onClick={() => setShowWhatsAppConfirm(true)} className="flex-1 py-2 bg-green-600 text-white rounded-xl text-sm font-medium">
              📱 Envoyer sur WhatsApp
            </button>
          )}

          {quote.status === "sent" && (
            <button onClick={() => onUpdateStatus(quote.id, "accepted")} className="flex-1 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium">
              ✅ Marquer comme Accepté
            </button>
          )}

          {quote.status === "accepted" && (
            <button onClick={() => onConvert(quote)} className="flex-1 py-2 bg-purple-600 text-white rounded-xl text-sm font-bold">
              🛒 Convertir en Vente
            </button>
          )}

          {quote.status === "converted" && (
            <div className="flex-1 py-2 bg-slate-100 text-slate-500 rounded-xl text-sm font-medium text-center">
              Déjà converti en vente
            </div>
          )}

          <button onClick={onClose} className="py-2 px-4 bg-slate-200 text-slate-700 rounded-xl text-sm font-medium">
            Fermer
          </button>
        </div>
      </div>

      {/* Modale de confirmation WhatsApp */}
      {showWhatsAppConfirm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Envoi WhatsApp</h3>
            <p className="text-sm text-slate-600">
              Voulez-vous vraiment ouvrir WhatsApp pour envoyer le devis <strong>{quote.quote_number}</strong> au client ?
              <br /><br />
              <em className="text-xs text-slate-500">Le statut du devis passera automatiquement à "Envoyé".</em>
            </p>
            <div className="flex gap-2">
              <button onClick={() => setShowWhatsAppConfirm(false)} className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium">Annuler</button>
              <button onClick={sendWhatsApp} className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-bold">Ouvrir WhatsApp</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Petite fonction pour le badge dans la modale
function getStatusBadgeHTML(status) {
  const styles = {
    draft: "bg-slate-100 text-slate-700",
    sent: "bg-blue-100 text-blue-700",
    accepted: "bg-emerald-100 text-emerald-700",
    converted: "bg-purple-100 text-purple-700",
    expired: "bg-red-100 text-red-700",
  };
  const labels = { draft: "Brouillon", sent: "Envoyé", accepted: "Accepté", converted: "Converti", expired: "Expiré" };
  return (
    <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${styles[status] || styles.draft}`}>
      {labels[status] || status}
    </span>
  );
}