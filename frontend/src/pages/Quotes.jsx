import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";




export default function Quotes() {
  const { activeShopId, enterprise } = useAuth();
  const [quotes, setQuotes] = useState([]);
  const [customers, setCustomers] = useState([]); // <-- NOUVEAU
  const navigate = useNavigate();

  useEffect(() => {
    if (!activeShopId) return;
    Promise.all([
      apiFetch(`/quotes?shop_id=${activeShopId}`),
      apiFetch("/customers") // <-- NOUVEAU
    ]).then(([q, c]) => {
      setQuotes(q);
      setCustomers(c);
    }).catch(console.error);
  }, [activeShopId]);

  const getCustomerName = (quote) => {
    if (quote.customer_name) return quote.customer_name; // Client occasionnel
    if (!quote.customer_id) return "Client anonyme";
    const c = customers.find(cust => cust.id === quote.customer_id);
    return c ? c.name : "Client inconnu";
  };

  const sendWhatsApp = (quote) => {
    const text = `Bonjour, voici votre devis *${quote.quote_number}* de la part de ${enterprise?.name || "notre boutique"}.\nMontant Total : *${Number(quote.total_amount).toLocaleString("fr-FR")} XAF*.\nMerci.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-lg font-bold">Proformas (Devis)</h1>
        <button onClick={() => navigate("/proformas/nouveau")} className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium">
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
                <td className="px-4 py-2 font-mono text-xs">{q.quote_number}</td>
                <td className="px-4 py-2">{getCustomerName(q)}</td> {/* <-- CORRIGÉ */}
                <td className="px-4 py-2 text-right font-bold">{Number(q.total_amount).toLocaleString("fr-FR")} F</td>
                <td className="px-4 py-2 text-center flex justify-center gap-2">
                  <button onClick={() => window.print()} className="text-blue-600 font-medium">PDF</button>
                  <button onClick={() => sendWhatsApp(q)} className="text-green-600 font-medium">WhatsApp</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}