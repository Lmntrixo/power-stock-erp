import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Printer,
  Share2,
  Link as LinkIcon,
  Wallet,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

const PAYMENT_METHOD_LABELS = {
  cash: "Espèces",
  mtn_momo: "MTN MoMo",
  orange_money: "Orange Money",
  bank: "Virement bancaire",
  other: "Autre",
};

export default function SaleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { activeShop, enterprise } = useAuth();

  const [sale, setSale] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [error, setError] = useState("");

  // États encaissement tardif
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentRef, setPaymentRef] = useState("");

  // États annulation / retour
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [returnItem, setReturnItem] = useState(null);
  const [returnQty, setReturnQty] = useState(1);
  const [returnReason, setReturnReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modale duplicata facture
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  async function loadData() {
    try {
      const [saleData, customersData] = await Promise.all([
        apiFetch(`/sales/${id}`),
        apiFetch("/customers"),
      ]);
      setSale(saleData);
      setCustomers(customersData);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, [id]);

  async function submitCancel() {
    if (!cancelReason.trim()) return alert("Le motif est obligatoire");
    setIsSubmitting(true);
    try {
      await apiFetch(`/sales/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason }),
      });
      alert("Vente annulée avec succès.");
      navigate("/ventes");
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submitReturn() {
    if (!returnReason.trim()) return alert("Le motif est obligatoire");
    if (returnQty <= 0) return alert("Quantité invalide");

    setIsSubmitting(true);
    try {
      await apiFetch(`/sales/${id}/return`, {
        method: "POST",
        body: JSON.stringify({
          reason: returnReason,
          items: [
            {
              product_id: returnItem.product_id,
              quantity: Number(returnQty),
            },
          ],
        }),
      });
      alert("Retour enregistré ! Le stock et les finances ont été mis à jour.");
      setReturnItem(null);
      setReturnQty(1);
      setReturnReason("");
      loadData();
    } catch (err) {
      alert(err.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!sale) return <div className="p-4 text-sm text-slate-500">Chargement...</div>;

  const customer = sale.customer_id
    ? customers.find((c) => c.id === sale.customer_id)
    : null;
  const customerName = customer ? customer.name : "Client passage";
  const remainingToPay = Number(sale.total_amount) - Number(sale.amount_paid);

  const copyPublicLink = () => {
    const url = `${window.location.origin}/facture/${sale.id}`;
    navigator.clipboard.writeText(url);
    alert("Lien copié ! Le client peut ouvrir cette facture sans se connecter.");
  };

  const sendWhatsAppInvoice = () => {
    const text = `Bonjour, voici votre facture *${sale.order_number}*.\nMontant : *${Number(
      sale.total_amount
    ).toLocaleString("fr-FR")} XAF*.\nVoir la facture : ${window.location.origin}/facture/${
      sale.id
    }`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button
        type="button"
        onClick={() => navigate("/ventes")}
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-[#11201B] font-medium"
      >
        <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
        Retour aux ventes
      </button>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-[#B42318] rounded-xl text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
        {/* En-tête Vente */}
        <div className="flex flex-wrap justify-between items-start gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#11201B]">
              {sale.order_number}
            </h1>
            <p className="text-sm text-slate-500">
              {sale.confirmed_at
                ? new Date(sale.confirmed_at).toLocaleString("fr-FR")
                : "—"}
            </p>
            <p className="text-sm font-medium mt-1">
              Client : <span className="text-[#00875A]">{customerName}</span>
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
              sale.status === "cancelled"
                ? "bg-red-50 text-[#B42318]"
                : "bg-emerald-50 text-[#00875A]"
            }`}
          >
            {sale.status}
          </span>
        </div>

        {/* Boutons Duplicata / Partage Facture */}
        {sale.status !== "cancelled" && sale.status !== "draft" && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowInvoiceModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#11201B] text-white text-xs font-medium hover:opacity-90"
            >
              <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
              Imprimer / Duplicata
            </button>
            <button
              type="button"
              onClick={sendWhatsAppInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00875A] hover:bg-[#047857] text-white text-xs font-medium"
            >
              <Share2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={copyPublicLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200 text-xs font-medium hover:bg-blue-100"
            >
              <LinkIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
              Copier le lien
            </button>
          </div>
        )}

        {/* Articles */}
        <div className="space-y-3">
          {sale.items.map((item) => {
            const maxReturnable = Number(item.quantity) - (item.returned_quantity || 0);

            return (
              <div
                key={item.id}
                className="flex justify-between items-center text-sm py-2 border-b border-slate-100"
              >
                <div>
                  <div className="font-medium text-[#11201B]">
                    {item.product_name || "Produit"}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {Number(item.quantity)} ×{" "}
                    {Number(item.unit_price).toLocaleString("fr-FR")} F
                  </div>
                  {item.returned_quantity > 0 && (
                    <div className="text-xs text-[#8A4B08] font-medium mt-0.5">
                      Déjà retourné : {item.returned_quantity}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-medium tabular-nums">
                    {Number(item.line_total).toLocaleString("fr-FR")} F
                  </span>

                  {sale.status !== "cancelled" && maxReturnable > 0 && (
                    <button
                      type="button"
                      onClick={() => setReturnItem({ ...item, maxReturnable })}
                      className="inline-flex items-center gap-1 text-xs text-[#B42318] hover:underline font-medium"
                    >
                      <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                      Retourner
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Totaux */}
        <div className="border-t pt-4 space-y-1 text-sm">
          <div className="flex justify-between">
            <span>Sous-total</span>
            <span className="tabular-nums">
              {Number(sale.subtotal).toLocaleString("fr-FR")} F
            </span>
          </div>
          <div className="flex justify-between">
            <span>Remise</span>
            <span className="tabular-nums">
              -{Number(sale.discount_amount).toLocaleString("fr-FR")} F
            </span>
          </div>
          <div className="flex justify-between font-bold text-lg pt-2 border-t mt-2">
            <span>TOTAL</span>
            <span className="tabular-nums">
              {Number(sale.total_amount).toLocaleString("fr-FR")} XAF
            </span>
          </div>
          <div className="flex justify-between text-[#00875A] font-medium">
            <span>Payé</span>
            <span className="tabular-nums">
              {Number(sale.amount_paid).toLocaleString("fr-FR")} XAF
            </span>
          </div>
        </div>

        {/* Historique des paiements (traçabilité MoMo / Orange / Espèces) */}
        {sale.payments && sale.payments.length > 0 && (
          <div className="border-t border-slate-200 pt-4 space-y-2">
            <h2 className="text-xs font-bold uppercase text-slate-500">
              Paiements enregistrés
            </h2>
            <div className="space-y-1.5">
              {sale.payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-lg"
                >
                  <div>
                    <span className="font-semibold text-[#11201B]">
                      {PAYMENT_METHOD_LABELS[p.method] || p.method}
                    </span>
                    {p.provider_ref && (
                      <span className="ml-2 font-mono text-slate-500">
                        Réf : {p.provider_ref}
                      </span>
                    )}
                    <div className="text-[11px] text-slate-400">
                      {p.paid_at ? new Date(p.paid_at).toLocaleString("fr-FR") : "—"}
                    </div>
                  </div>
                  <span
                    className={`font-bold tabular-nums ${
                      Number(p.amount) < 0 ? "text-[#B42318]" : "text-[#00875A]"
                    }`}
                  >
                    {Number(p.amount).toLocaleString("fr-FR")} XAF
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2 pt-4 border-t border-slate-200">
          {sale.status !== "cancelled" && remainingToPay > 0 && (
            <button
              type="button"
              onClick={() => {
                setPaymentAmount(remainingToPay);
                setPaymentMethod("cash");
                setPaymentRef("");
                setShowPaymentModal(true);
              }}
              className="w-full py-3 rounded-xl bg-[#00875A] hover:bg-[#047857] text-white text-sm font-bold flex items-center justify-center gap-2 transition"
            >
              <Wallet className="w-4 h-4" strokeWidth={1.75} />
              Encaisser le reste à payer ({remainingToPay.toLocaleString("fr-FR")} XAF)
            </button>
          )}

          {sale.status !== "cancelled" && (
            <button
              type="button"
              onClick={() => setShowCancelModal(true)}
              className="w-full py-2.5 rounded-xl bg-red-50 text-[#B42318] border border-red-200 text-sm font-semibold hover:bg-red-100 flex items-center justify-center gap-2 transition"
            >
              <XCircle className="w-4 h-4" strokeWidth={1.75} />
              Annuler complètement cette vente
            </button>
          )}
        </div>
      </div>

      {/* --- MODAL : Duplicata Facture Imprimable --- */}
      {showInvoiceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 print:static print:bg-transparent print:p-0">
          <div className="print-area bg-white rounded-2xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl print:max-h-none print:shadow-none print:p-0">
            <div className="overflow-y-auto flex-1 space-y-5 pr-1 print:overflow-visible">
              <div className="text-center border-b-2 border-slate-200 pb-4">
                <h1 className="font-display text-2xl font-bold uppercase text-[#11201B]">
                  {enterprise?.name || "MON ENTREPRISE"}
                </h1>
                <p className="text-sm font-semibold text-slate-700">
                  {activeShop?.name} {activeShop?.ville ? `- ${activeShop.ville}` : ""}
                </p>
                <p className="text-xs text-slate-400 uppercase font-bold mt-2">
                  Facture — Duplicata
                </p>
              </div>

              <div className="flex justify-between text-sm">
                <div>
                  <p className="text-xs text-slate-400 uppercase font-bold">Facturé à</p>
                  <p className="font-semibold text-[#11201B]">{customerName}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold text-[#11201B]">#{sale.order_number}</p>
                  <p className="text-xs text-slate-500">
                    {sale.confirmed_at
                      ? new Date(sale.confirmed_at).toLocaleDateString("fr-FR")
                      : "—"}
                  </p>
                </div>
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
                  {sale.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2">{item.product_name || "Produit"}</td>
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

              <div className="border-t pt-3 flex flex-col items-end space-y-1 text-sm">
                <div className="flex justify-between w-48">
                  <span>Sous-total</span>
                  <span className="tabular-nums">
                    {Number(sale.subtotal).toLocaleString("fr-FR")} F
                  </span>
                </div>
                {Number(sale.discount_amount) > 0 && (
                  <div className="flex justify-between w-48">
                    <span>Remise</span>
                    <span className="tabular-nums">
                      -{Number(sale.discount_amount).toLocaleString("fr-FR")} F
                    </span>
                  </div>
                )}
                <div className="flex justify-between w-48 text-base font-bold border-t pt-2">
                  <span>TOTAL</span>
                  <span className="tabular-nums">
                    {Number(sale.total_amount).toLocaleString("fr-FR")} XAF
                  </span>
                </div>
                <div className="flex justify-between w-48 text-[#00875A] font-medium">
                  <span>Payé</span>
                  <span className="tabular-nums">
                    {Number(sale.amount_paid).toLocaleString("fr-FR")} XAF
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-4 mt-4 border-t no-print shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 bg-[#11201B] text-white rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" strokeWidth={1.75} />
                Imprimer / PDF
              </button>
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
                className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-sm font-medium"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL : Annulation complète --- */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="font-display font-bold text-lg text-[#B42318]">
              Annuler la vente ?
            </h2>
            <p className="text-sm text-slate-600">
              Le stock restant sera remis en rayon.
              {Number(sale.amount_paid) > 0 &&
                ` Un remboursement de ${Number(sale.amount_paid).toLocaleString(
                  "fr-FR"
                )} XAF sera enregistré.`}
            </p>
            <div>
              <label className="text-xs font-medium text-slate-600">Motif obligatoire</label>
              <input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex: Erreur de caisse..."
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={submitCancel}
                disabled={isSubmitting}
                className="flex-1 py-2 bg-[#B42318] text-white rounded-lg text-sm font-bold disabled:opacity-50"
              >
                {isSubmitting ? "Annulation..." : "Confirmer l'annulation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL : Retour partiel --- */}
      {returnItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="font-display font-bold text-lg text-[#11201B]">
              Retour de marchandise
            </h2>
            <p className="text-sm text-slate-600">
              Article :{" "}
              <span className="font-medium text-[#11201B]">{returnItem.product_name}</span>
              <br />
              Maximum retournable :{" "}
              <span className="font-bold text-[#00875A]">{returnItem.maxReturnable}</span>
            </p>

            <div>
              <label className="text-xs font-medium text-slate-600">
                Quantité à retourner
              </label>
              <input
                type="number"
                min="1"
                max={returnItem.maxReturnable}
                value={returnQty}
                onChange={(e) => setReturnQty(e.target.value)}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600">Motif du retour</label>
              <input
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Ex: Produit défectueux..."
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReturnItem(null)}
                className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={submitReturn}
                disabled={isSubmitting}
                className="flex-1 py-2 bg-[#00875A] text-white rounded-lg text-sm font-bold disabled:opacity-50"
              >
                {isSubmitting ? "Enregistrement..." : "Valider le retour"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL : Encaissement tardif (multi-modes + référence) --- */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="font-display font-bold text-lg text-[#00875A]">
              Encaisser un règlement
            </h2>
            <div className="bg-slate-50 p-3 rounded-lg text-sm">
              Reste à payer :{" "}
              <strong className="tabular-nums">
                {remainingToPay.toLocaleString("fr-FR")} XAF
              </strong>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600">Mode de paiement</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="cash">Espèces</option>
                <option value="mtn_momo">MTN MoMo</option>
                <option value="orange_money">Orange Money</option>
                <option value="bank">Virement bancaire</option>
                <option value="other">Autre</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600">
                Montant reçu (XAF)
              </label>
              <input
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold tabular-nums"
              />
            </div>

            {(paymentMethod === "mtn_momo" || paymentMethod === "orange_money") && (
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Référence transaction
                </label>
                <input
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="Ex: MP261201..."
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch(`/sales/${id}/payments`, {
                      method: "POST",
                      body: JSON.stringify({
                        method: paymentMethod,
                        amount: Number(paymentAmount),
                        provider_ref: paymentRef || null,
                      }),
                    });
                    setShowPaymentModal(false);
                    loadData();
                  } catch (err) {
                    alert(err.message);
                  }
                }}
                className="flex-1 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-lg text-sm font-bold"
              >
                Valider le paiement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}