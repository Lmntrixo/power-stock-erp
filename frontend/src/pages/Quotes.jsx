import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Quotes() {
  // ✅ AJOUT de activeShop ici
  const { activeShopId, activeShop, enterprise } = useAuth();
  const [quotes, setQuotes] = useState([]);
  const [printQuote, setPrintQuote] = useState(null);
  const [customers, setCustomers] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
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
  }, [activeShopId]);

  const getCustomerName = (quote) => {
    if (quote.customer_name) return quote.customer_name;
    if (!quote.customer_id) return "Client anonyme";
    const c = customers.find((cust) => cust.id === quote.customer_id);
    return c ? c.name : "Client inconnu";
  };

  const sendWhatsApp = (quote) => {
    const text = `Bonjour, voici votre devis *${quote.quote_number}* de la part de ${
      enterprise?.name || "notre boutique"
    }.\nMontant Total : *${Number(quote.total_amount).toLocaleString(
      "fr-FR"
    )} XAF*.\nMerci.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-lg font-bold">Proformas (Devis)</h1>
        <button
          onClick={() => navigate("/proformas/nouveau")}
          className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium"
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
              <th className="px-4 py-2 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((q) => (
              <tr key={q.id} className="border-t">
                <td className="px-4 py-2 font-mono text-xs">
                  {q.quote_number}
                </td>
                <td className="px-4 py-2">{getCustomerName(q)}</td>
                <td className="px-4 py-2 text-right font-bold">
                  {Number(q.total_amount).toLocaleString("fr-FR")} F
                </td>
                <td className="px-4 py-2 text-center flex justify-center gap-2">
                  <button
                    onClick={() => setPrintQuote(q)}
                    className="text-blue-600 font-medium"
                  >
                    PDF
                  </button>
                  <button
                    onClick={() => sendWhatsApp(q)}
                    className="text-green-600 font-medium"
                  >
                    WhatsApp
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ✅ Bloc DÉPLACÉ dans le return, à la fin */}
      {printQuote && (
        <QuotePrintModal
          quote={printQuote}
          enterprise={enterprise}
          activeShop={activeShop}
          onClose={() => setPrintQuote(null)}
        />
      )}
    </div>
  );
}

function QuotePrintModal({ quote, enterprise, activeShop, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="print-area bg-white rounded-2xl p-8 max-w-2xl w-full space-y-6 shadow-2xl">
        {/* En-tête */}
        <div className="flex justify-between border-b-2 border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-black uppercase text-slate-900">
              {enterprise?.name || "MON ENTREPRISE"}
            </h1>
            <p className="text-sm font-semibold">
              {activeShop?.name} - {activeShop?.ville}
            </p>
            <p className="text-xs text-slate-500">
              📞 {activeShop?.phone_number || ""}
            </p>
          </div>
          <div className="text-right">
            <h2 className="text-xl font-bold text-slate-400 uppercase">
              Devis / Proforma
            </h2>
            <p className="font-mono font-bold">#{quote.quote_number}</p>
            <p className="text-xs text-slate-500">
              {new Date(quote.created_at).toLocaleDateString("fr-FR")}
            </p>
          </div>
        </div>

        {/* Client */}
        <div>
          <p className="text-xs text-slate-400 uppercase font-bold">Client</p>
          <p className="font-semibold text-slate-800">
            {quote.customer_name || "Client passage"}
          </p>
        </div>

        {/* Lignes */}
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
                <td className="py-2 text-right">
                  {Number(item.unit_price).toLocaleString("fr-FR")}
                </td>
                <td className="py-2 text-right font-medium">
                  {Number(item.line_total).toLocaleString("fr-FR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-right text-lg font-black border-t pt-3">
          TOTAL: {Number(quote.total_amount).toLocaleString("fr-FR")} XAF
        </div>

        <div className="flex gap-2 no-print pt-2">
          <button
            onClick={() => window.print()}
            className="flex-1 py-2 bg-slate-800 text-white rounded-xl text-sm font-medium"
          >
            🖨️ Imprimer
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-2 bg-slate-100 text-slate-700 rounded-xl text-sm font-medium"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}