import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Store, Phone, Mail, Printer } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function PublicInvoice() {
  const { id } = useParams();
  const [sale, setSale] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/public/facture/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error("Facture introuvable");
        return r.json();
      })
      .then(setSale)
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] p-4">
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-sm">
          <p className="text-[#B42318] font-medium">{error}</p>
          <p className="text-sm text-slate-500 mt-2">
            Vérifiez le lien ou contactez votre commerçant.
          </p>
        </div>
      </div>
    );
  }

  if (!sale) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        Chargement de la facture...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center p-4">
      <div className="print-area bg-white rounded-2xl p-6 sm:p-8 max-w-2xl w-full space-y-6 shadow-xl">
        {/* EN-TÊTE ENTREPRISE */}
        <div className="text-center border-b-2 border-slate-200 pb-4">
          {sale.enterprise_logo_url && (
            <img
              src={`${API_URL.replace("/api", "")}${sale.enterprise_logo_url}`}
              alt="Logo"
              onError={(e) => {
                // Masque l'image proprement si le fichier est absent sur le serveur
                e.currentTarget.style.display = "none";
              }}
              className="h-16 mx-auto mb-2 object-contain"
            />
          )}
          <h1 className="font-display text-2xl font-bold uppercase text-[#11201B]">
            {sale.enterprise_name || "MON ENTREPRISE"}
          </h1>
          <p className="text-sm font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 mt-1">
            <Store className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
            {sale.shop_name} {sale.shop_ville ? `- ${sale.shop_ville}` : ""}
          </p>
          <p className="text-xs text-slate-500 flex items-center justify-center gap-3 mt-1">
            {sale.enterprise_phone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3 h-3" strokeWidth={1.75} />
                {sale.enterprise_phone}
              </span>
            )}
            {sale.enterprise_email && (
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3 h-3" strokeWidth={1.75} />
                {sale.enterprise_email}
              </span>
            )}
          </p>
          {sale.enterprise_niu && (
            <p className="text-xs text-slate-500 mt-1">NIU : {sale.enterprise_niu}</p>
          )}
          {sale.enterprise_legal_mention && (
            <p className="text-xs text-slate-500 italic">{sale.enterprise_legal_mention}</p>
          )}
        </div>

        {/* INFOS DOCUMENT */}
        <div className="flex justify-between text-sm">
          <div>
            <p className="text-xs text-slate-400 uppercase font-bold">Facturé à</p>
            <p className="font-semibold text-[#11201B]">{sale.customer_name}</p>
            {sale.customer_niu && (
              <p className="text-xs text-slate-500">NIU : {sale.customer_niu}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400 uppercase font-bold">Détails</p>
            <p className="font-mono font-semibold text-[#11201B]">#{sale.order_number}</p>
            <p className="text-xs text-slate-500">
              {sale.confirmed_at
                ? new Date(sale.confirmed_at).toLocaleDateString("fr-FR")
                : "—"}
            </p>
          </div>
        </div>

        {/* TABLEAU ARTICLES */}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-left text-xs text-slate-500 uppercase">
              <th className="py-2 font-semibold">Désignation</th>
              <th className="py-2 text-center font-semibold">Qté</th>
              <th className="py-2 text-right font-semibold">P.U.</th>
              <th className="py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sale.items?.map((item) => (
              <tr key={item.id}>
                <td className="py-2 text-[#11201B]">{item.product_name || "—"}</td>
                <td className="py-2 text-center text-slate-600 tabular-nums">
                  {Number(item.quantity)}
                </td>
                <td className="py-2 text-right text-slate-600 tabular-nums">
                  {Number(item.unit_price).toLocaleString("fr-FR")}
                </td>
                <td className="py-2 text-right font-medium text-[#11201B] tabular-nums">
                  {Number(item.line_total).toLocaleString("fr-FR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* TOTAUX */}
        <div className="border-t border-slate-300 pt-3 flex flex-col items-end space-y-1">
          <div className="flex justify-between w-48 text-sm text-slate-600">
            <span>Sous-total</span>
            <span className="tabular-nums">
              {Number(sale.subtotal).toLocaleString("fr-FR")} F
            </span>
          </div>
          {Number(sale.discount_amount) > 0 && (
            <div className="flex justify-between w-48 text-sm text-slate-600">
              <span>Remise</span>
              <span className="tabular-nums">
                -{Number(sale.discount_amount).toLocaleString("fr-FR")} F
              </span>
            </div>
          )}
          <div className="flex justify-between w-48 text-lg font-bold text-[#11201B] pt-2 border-t border-slate-200 mt-2">
            <span>TOTAL</span>
            <span className="tabular-nums">
              {Number(sale.total_amount).toLocaleString("fr-FR")} XAF
            </span>
          </div>
          <div className="flex justify-between w-48 text-sm font-medium text-[#00875A]">
            <span>Payé</span>
            <span className="tabular-nums">
              {Number(sale.amount_paid).toLocaleString("fr-FR")} XAF
            </span>
          </div>
        </div>

        {/* PIED DE PAGE */}
        <div className="text-center text-xs text-slate-400 pt-4 border-t border-slate-100">
          {sale.sold_by_name && <p>Vendeur : {sale.sold_by_name}</p>}
          <p className="text-center text-xs font-bold text-slate-700 uppercase tracking-wide mt-1">
            Facture Normalisée
          </p>
          <p className="mt-1 font-semibold">Merci de votre visite !</p>
          <p className="mt-1 text-[10px]">Cette facture est accessible via un lien privé.</p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print w-full py-2.5 bg-[#11201B] hover:opacity-90 text-white rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition"
        >
          <Printer className="w-4 h-4" strokeWidth={1.75} />
          Imprimer / Enregistrer en PDF
        </button>
      </div>
    </div>
  );
}