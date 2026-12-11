import { useState, useEffect, useDeferredValue } from "react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";
import { formatQty, formatXAF } from "../utils/format";
import { useLocation } from "react-router-dom"; // ✅ Ajout

export default function Caisse() {
  const { activeShopId } = useAuth();
  const location = useLocation(); // ✅ Ajout
  const [sourceQuoteId, setSourceQuoteId] = useState(null); // Pour savoir si le panier vient d'un devis

  const [showNewClient, setShowNewClient] = useState(false);
  const [newClient, setNewClient] = useState({ name: "", phone: "" });
  
  // === État catalogue ===
  const [products, setProducts] = useState([]);
  const [stockByProduct, setStockByProduct] = useState({});
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  // === État panier ===
  const [cart, setCart] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [discountAmount, setDiscountAmount] = useState(0);

  // === État UI ===
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [currentSale, setCurrentSale] = useState(null);
  const [showPayment, setShowPayment] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);

  // === État Session Caisse ===
  const [currentSession, setCurrentSession] = useState(null);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [initialAmount, setInitialAmount] = useState("0");
  const [countedAmount, setCountedAmount] = useState("");

  // Chargement initial : produits + stock + clients + session
  useEffect(() => {
    if (!activeShopId) return;
    let cancelled = false;

    async function load() {
      try {
        const [prods, stock, custs, session] = await Promise.all([
          apiFetch("/products?limit=500"), // ou 1000 si tu veux être large
          apiFetch(`/stock?shop_id=${activeShopId}`),
          apiFetch("/customers"),
          apiFetch(`/cash-sessions/current?shop_id=${activeShopId}`)
        ]);
        if (!cancelled) {
          setProducts(prods);
          const stockMap = {};
          stock.forEach((s) => {
            stockMap[s.product_id] = Number(s.quantity);
          });
          setStockByProduct(stockMap);
          setCustomers(custs);
          setCurrentSession(session);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [activeShopId]);

    // ✅ Remplit le panier si on arrive depuis un devis converti
  useEffect(() => {
    if (location.state?.quoteItems && products.length > 0) {
      const items = location.state.quoteItems;
      
      // Mappe les articles du devis avec les vrais produits du catalogue
      const newCart = items.map((qi) => {
        const prod = products.find((p) => p.id === qi.product_id);
        if (!prod) return null; // Le produit a peut-être été supprimé
        return {
          product: prod,
          quantity: Number(qi.quantity),
          unit_price: Number(qi.unit_price)
        };
      }).filter(Boolean); // Retire les null

      setCart(newCart);
      if (location.state.customerId) setCustomerId(location.state.customerId);
      
      // On mémorise l'ID du devis pour le passer en "Converti" à la validation
      if (location.state.quoteId) setSourceQuoteId(location.state.quoteId);
      
      // Nettoie l'historique pour éviter de recharger le panier si on rafraîchit la page
      window.history.replaceState({}, document.title);
    }
  }, [location.state, products]);

  // Fonctions Caisse
  async function handleOpenSession() {
    try {
      await apiFetch("/cash-sessions/open", {
        method: "POST",
        body: JSON.stringify({ shop_id: activeShopId, initial_amount: Number(initialAmount) }),
      });
      setShowOpenModal(false);
      const data = await apiFetch(`/cash-sessions/current?shop_id=${activeShopId}`);
      setCurrentSession(data);
    } catch (err) { alert(err.message); }
  }

  async function handleCloseSession() {
    try {
      await apiFetch(`/cash-sessions/${currentSession.session.id}/close`, {
        method: "POST",
        body: JSON.stringify({ counted_amount: Number(countedAmount) }),
      });
      setShowCloseModal(false);
      setCurrentSession(null);
      alert("Caisse fermée avec succès !");
    } catch (err) { alert(err.message); }
  }

  const filteredProducts = products.filter((p) => {
    const term = deferredSearch.trim().toLowerCase();
    return (
      !term ||
      p.name.toLowerCase().includes(term) ||
      p.sku.toLowerCase().includes(term)
    );
  });

  function addToCart(product) {
    const stockAvailable = stockByProduct[product.id] || 0;
    const inCart = cart.find((item) => item.product.id === product.id);
    const currentQty = inCart ? inCart.quantity : 0;

    if (currentQty + 1 > stockAvailable) {
      setError(`Stock insuffisant pour "${product.name}" (disponible: ${stockAvailable})`);
      return;
    }
    setError("");

    if (inCart) {
      setCart(cart.map((item) => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
      setCart([...cart, { product, quantity: 1, unit_price: Number(product.sale_price) }]);
    }
  }

  function updateQty(productId, newQty) {
    const stockAvailable = stockByProduct[productId] || 0;
    if (newQty <= 0) {
      setCart(cart.filter((item) => item.product.id !== productId));
      return;
    }
    if (newQty > stockAvailable) {
      setError(`Stock insuffisant (disponible: ${stockAvailable})`);
      return;
    }
    setError("");
    setCart(cart.map((item) => item.product.id === productId ? { ...item, quantity: newQty } : item));
  }

  const subtotal = cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const total = subtotal - discountAmount;

  async function handleValidate() {
    if (cart.length === 0 || !currentSession) return;
    setError("");
    setLoading(true);

    try {
      const draftData = {
        shop_id: activeShopId,
        customer_id: customerId || null,
        discount_amount: discountAmount,
        tax_amount: 0,
        items: cart.map((item) => ({
          product_id: item.product.id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          discount_amount: 0,
        })),
      };
      const draft = await apiFetch("/sales", {
        method: "POST",
        body: JSON.stringify(draftData),
      });

      await apiFetch(`/sales/${draft.id}/confirm`, { method: "POST" });
      const fullSale = await apiFetch(`/sales/${draft.id}`);
            // ✅ Si la vente vient d'un devis, on le marque comme converti
      if (sourceQuoteId) {
        await apiFetch(`/quotes/${sourceQuoteId}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: "converted" }),
        });
        setSourceQuoteId(null); // Reset
      }
      setCurrentSale(fullSale);
      setShowPayment(true);
      setCart([]);
      setCustomerId("");
      setDiscountAmount(0);

      const newStock = await apiFetch(`/stock?shop_id=${activeShopId}`);
      const stockMap = {};
      newStock.forEach((s) => {
        stockMap[s.product_id] = Number(s.quantity);
      });
      setStockByProduct(stockMap);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handlePaymentComplete() {
    setShowPayment(false);
    setShowReceipt(true);
    // Mettre à jour l'attendu en caisse en arrière-plan
    apiFetch(`/cash-sessions/current?shop_id=${activeShopId}`).then(setCurrentSession).catch(console.error);
  }

  function handleCloseReceipt() {
    setShowReceipt(false);
    setCurrentSale(null);
  }

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* BANDEAU CAISSE */}
      <div className="w-full">
        {!currentSession ? (
          <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded-xl flex justify-between items-center shadow-sm">
            <div>
              <p className="font-bold text-sm">⚠️ Caisse fermée</p>
              <p className="text-xs">Ouvrez la caisse pour encaisser des ventes.</p>
            </div>
            <button onClick={() => setShowOpenModal(true)} className="px-4 py-2 bg-red-600 text-white rounded-lg font-medium text-sm hover:bg-red-700 transition">
              Ouvrir la caisse
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl flex justify-between items-center shadow-sm">
            <div>
              <p className="font-bold text-sm">✅ Caisse ouverte</p>
              <p className="text-xs">
                Depuis {new Date(currentSession.session.opened_at).toLocaleTimeString("fr-FR")} • 
                Attendu en tiroir : <strong>{Number(currentSession.expected_in_drawer).toLocaleString("fr-FR")} XAF</strong>
              </p>
            </div>
            <button onClick={() => { setCountedAmount(currentSession.expected_in_drawer.toString()); setShowCloseModal(true); }} className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium text-sm hover:bg-emerald-700 transition">
              Fermer la caisse
            </button>
          </div>
        )}
      </div>

      {/* GRILLE PRINCIPALE */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 flex-1">
        {/* === COLONNE GAUCHE : Recherche + Produits === */}
        <div className="space-y-4">
          <input
            type="search"
            placeholder="🔍 Rechercher un produit par nom ou SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-4 py-3 rounded-lg bg-white border border-slate-200 text-sm"
            autoFocus
          />

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {filteredProducts.map((product) => {
              const stock = stockByProduct[product.id] || 0;
              const isOutOfStock = stock <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToCart(product)}
                  disabled={isOutOfStock}
                  className={`text-left p-3 rounded-xl border transition ${
                    isOutOfStock ? "bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed" : "bg-white border-slate-200 hover:border-emerald-400 hover:shadow-sm"
                  }`}
                >
                  <div className="font-semibold text-slate-900 text-sm truncate">{product.name}</div>
                  <div className="text-xs text-slate-500 mt-1">SKU: {product.sku}</div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="font-bold text-emerald-700 text-sm">{Number(product.sale_price).toLocaleString("fr-FR")} XAF</span>
                    <span className="text-xs text-slate-600">Stock: {stock}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* === COLONNE DROITE : Panier === */}
        <aside className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:sticky lg:top-4 lg:h-[calc(100vh-160px)]">
          <h2 className="font-bold text-slate-900 mb-3">🛒 Panier</h2>

          <div className="flex gap-2 mb-3">
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm">
              <option value="">Client passage (anonyme)</option>
              {customers.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
            <button type="button" onClick={() => setShowNewClient(true)} className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-sm font-medium hover:bg-slate-200" title="Créer un client">+</button>
          </div>

          {showNewClient && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 mb-3">
              <input placeholder="Nom du client" value={newClient.name} onChange={e => setNewClient({...newClient, name: e.target.value})} className="w-full px-2 py-1 border rounded text-sm" />
              <input placeholder="Téléphone (optionnel)" value={newClient.phone} onChange={e => setNewClient({...newClient, phone: e.target.value})} className="w-full px-2 py-1 border rounded text-sm" />
              <div className="flex gap-2">
                <button onClick={async () => {
                    if(!newClient.name) return;
                    try {
                      const created = await apiFetch("/customers", { method: "POST", body: JSON.stringify({ ...newClient, is_active: true }) });
                      setCustomers([...customers, created]);
                      setCustomerId(created.id);
                      setShowNewClient(false);
                      setNewClient({ name: "", phone: "" });
                    } catch(err) { alert(err.message); }
                  }} className="flex-1 bg-emerald-600 text-white rounded py-1 text-xs">Créer</button>
                <button onClick={() => setShowNewClient(false)} className="flex-1 bg-slate-200 rounded py-1 text-xs">Annuler</button>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto space-y-2 mb-3">
            {cart.length === 0 ? (
              <div className="text-center text-sm text-slate-400 py-8">Panier vide</div>
            ) : (
              cart.map((item) => (
                <div key={item.product.id} className="border-b border-slate-100 pb-2">
                  <div className="font-medium text-sm text-slate-900">{item.product.name}</div>
                  <div className="flex items-center justify-between mt-1">
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => updateQty(item.product.id, item.quantity - 1)} className="w-7 h-7 rounded bg-slate-100 text-slate-700 font-bold">−</button>
                      <span className="w-8 text-center text-sm font-medium">{formatQty(item.quantity)}</span>
                      <button type="button" onClick={() => updateQty(item.product.id, item.quantity + 1)} className="w-7 h-7 rounded bg-slate-100 text-slate-700 font-bold">+</button>
                    </div>
                    <span className="font-semibold text-sm text-slate-900">{(item.quantity * item.unit_price).toLocaleString("fr-FR")} XAF</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {cart.length > 0 && (
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">Sous-total</span>
                <span className="font-medium">{subtotal.toLocaleString("fr-FR")} XAF</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-600">Remise</span>
                <input type="number" min="0" max={subtotal} value={discountAmount} onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)} className="w-24 px-2 py-1 text-right border rounded text-sm" />
              </div>
              <div className="flex justify-between text-base font-bold border-t pt-2">
                <span>TOTAL</span>
                <span className="text-emerald-700">{total.toLocaleString("fr-FR")} XAF</span>
              </div>
              <button
                type="button"
                onClick={handleValidate}
                disabled={loading || !currentSession}
                className="w-full py-3 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50 mt-2"
              >
                {loading ? "Validation..." : (!currentSession ? "Caisse fermée" : "✓ VALIDER LA VENTE")}
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* MODALS : Paiement et Ticket */}
      {showPayment && currentSale && (
        <PaymentModal sale={currentSale} onComplete={handlePaymentComplete} onClose={() => setShowPayment(false)} />
      )}
      {showReceipt && currentSale && (
        <ReceiptModal sale={currentSale} products={products} customers={customers} onClose={handleCloseReceipt} />
      )}

      {/* MODAL OUVERTURE CAISSE */}
      {showOpenModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="text-lg font-bold">Ouvrir la caisse</h2>
            <p className="text-xs text-slate-600">Saisissez le montant en espèces présent dans le tiroir avant de commencer.</p>
            <div>
              <label className="text-xs font-medium text-slate-600">Fond de caisse (XAF)</label>
              <input type="number" value={initialAmount} onChange={(e) => setInitialAmount(e.target.value)} className="w-full mt-1 px-3 py-2 border rounded text-lg font-bold" />
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={() => setShowOpenModal(false)} className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium">Annuler</button>
              <button onClick={handleOpenSession} className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-sm font-bold">Ouvrir</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL FERMETURE CAISSE */}
      {showCloseModal && currentSession && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <h2 className="text-lg font-bold">Clôture de caisse</h2>
            
            <div className="bg-slate-50 p-3 rounded text-sm space-y-1">
              <div className="flex justify-between"><span>Fond initial :</span> <span>{Number(currentSession.session.initial_amount).toLocaleString("fr-FR")} F</span></div>
              <div className="flex justify-between text-emerald-600"><span>+ Ventes espèces :</span> <span>{Number(currentSession.cash_sales).toLocaleString("fr-FR")} F</span></div>
              <div className="flex justify-between text-red-600"><span>- Dépenses espèces :</span> <span>{Number(currentSession.cash_expenses).toLocaleString("fr-FR")} F</span></div>
              <div className="flex justify-between font-bold border-t pt-1 mt-1 text-base"><span>Attendu en tiroir :</span> <span>{Number(currentSession.expected_in_drawer).toLocaleString("fr-FR")} F</span></div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600">Montant réellement compté (XAF)</label>
              <input type="number" value={countedAmount} onChange={(e) => setCountedAmount(e.target.value)} className="w-full mt-1 px-3 py-2 border rounded text-lg font-bold" />
            </div>

            {countedAmount && (
              <div className={`p-2 rounded text-center text-sm font-bold ${
                Number(countedAmount) === Number(currentSession.expected_in_drawer) ? "bg-emerald-100 text-emerald-700" :
                Number(countedAmount) > Number(currentSession.expected_in_drawer) ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"
              }`}>
                Écart : {(Number(countedAmount) - Number(currentSession.expected_in_drawer)).toLocaleString("fr-FR")} XAF
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button onClick={() => setShowCloseModal(false)} className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium">Annuler</button>
              <button onClick={handleCloseSession} className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-bold">Confirmer la clôture</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ... GARDE LE RESTE DE TON FICHIER ICI (PaymentModal, ReceiptModal, etc.) ...

// ============================================================
// Composant PaymentModal : gestion du paiement multi-modes
// ============================================================
function PaymentModal({ sale, onComplete, onClose }) {
  const [method, setMethod] = useState("cash");
  const [amount, setAmount] = useState("");
  const [providerRef, setProviderRef] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [payments, setPayments] = useState([]);

  const total = Number(sale.total_amount);
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const remaining = total - paid;

  async function handleAddPayment(e) {
    e.preventDefault();
    setError("");
    const amt = Number(amount);

    if (amt <= 0) {
      setError("Le montant doit être supérieur à 0");
      return;
    }
    if (amt > remaining) {
      setError(`Le montant dépasse le reste à payer (${remaining} XAF)`);
      return;
    }

    setSubmitting(true);
    try {
      const payment = await apiFetch(`/sales/${sale.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          method,
          amount: amt,
          provider_ref: providerRef || null,
        }),
      });
      setPayments([...payments, payment]);
      setAmount("");
      setProviderRef("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4">
        <h2 className="text-lg font-bold">💰 Encaissement</h2>

        <div className="bg-slate-50 rounded-lg p-3 text-sm">
          <div className="flex justify-between">
            <span>Total à payer</span>
            <span className="font-bold">{total.toLocaleString("fr-FR")} XAF</span>
          </div>
          <div className="flex justify-between">
            <span>Déjà payé</span>
            <span>{paid.toLocaleString("fr-FR")} XAF</span>
          </div>
          <div className="flex justify-between font-bold text-emerald-700 border-t pt-2 mt-2">
            <span>Reste à payer</span>
            <span>{remaining.toLocaleString("fr-FR")} XAF</span>
          </div>
        </div>

        {/* Liste des paiements ajoutés */}
        {payments.length > 0 && (
          <div className="space-y-1">
            {payments.map((p, i) => (
              <div key={i} className="flex justify-between text-sm bg-emerald-50 px-3 py-1.5 rounded">
                <span>✓ {p.method}</span>
                <span className="font-medium">{Number(p.amount).toLocaleString("fr-FR")} XAF</span>
              </div>
            ))}
          </div>
        )}

        {/* Formulaire paiement (visible si reste à payer) */}
        {remaining > 0 && (
          <form onSubmit={handleAddPayment} className="space-y-3 border-t pt-3">
            {error && <div className="p-2 bg-red-50 text-red-700 text-xs rounded">{error}</div>}

            <div>
              <label className="text-xs font-medium text-slate-600">Mode de paiement</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
              >
                <option value="cash">💵 Espèces</option>
                <option value="mtn_momo">📱 MTN MoMo</option>
                <option value="orange_money">📱 Orange Money</option>
                <option value="bank">🏦 Virement</option>
                <option value="other">Autre</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600">Montant (XAF)</label>
              <input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Max ${remaining}`}
                className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
              />
            </div>

            {(method === "mtn_momo" || method === "orange_money") && (
              <div>
                <label className="text-xs font-medium text-slate-600">Référence transaction</label>
                <input
                  value={providerRef}
                  onChange={(e) => setProviderRef(e.target.value)}
                  placeholder="Ex: MP261201..."
                  className="w-full mt-1 px-3 py-2 border rounded-lg text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 rounded-lg bg-slate-800 text-white text-sm font-medium disabled:opacity-50"
            >
              + Ajouter ce paiement
            </button>
          </form>
        )}

        {/* Actions finales */}
        <div className="flex gap-2 pt-2 border-t">
          {remaining <= 0 ? (
            <button
              type="button"
              onClick={onComplete}
              className="flex-1 py-3 rounded-lg bg-emerald-600 text-white font-semibold"
            >
              ✓ TERMINER & AFFICHER LE TICKET
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm"
            >
              Payer plus tard (laisser la vente ouverte)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Composant ReceiptModal : FACTURE PROFESSIONNELLE
// ============================================================
function ReceiptModal({ sale, products = [], customers = [], onClose }) {
  const { user, activeShop, enterprise } = useAuth();

  const getProductName = (productId) => {
    const p = products.find((prod) => prod.id === productId);
    return p ? p.name : "Produit";
  };

  const getCustomerName = () => {
    if (!sale.customer_id) return "Client passage";
    const c = customers.find((cust) => cust.id === sale.customer_id);
    return c ? c.name : "Client inconnu";
  };

    const getCustomer = () => {
    if (!sale.customer_id) return null;
    return customers.find((cust) => cust.id === sale.customer_id);
  };
      const copyPublicLink = () => {
    const url = `${window.location.origin}/facture/${sale.id}`;
    navigator.clipboard.writeText(url);
    alert("Lien copié ! Le client peut ouvrir cette URL sans se connecter.");
  };

  const sendWhatsAppInvoice = () => {
    const text = `Bonjour, voici votre facture *${sale.order_number}*.\nMontant : *${Number(sale.total_amount).toLocaleString("fr-FR")} XAF*.\nVoir la facture : ${window.location.origin}/facture/${sale.id}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 print:static print:bg-transparent print:p-0">
      {/* La classe print-area est utilisée par le CSS d'impression */}
      <div className="print-area bg-white rounded-2xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl print:max-h-none print:shadow-none print:p-0">
        
        {/* Zone scrollable de la facture */}
        <div className="overflow-y-auto flex-1 space-y-6 pr-1 print:overflow-visible">
          {/* En-tête Entreprise */}
          <div className="text-center border-b-2 border-slate-200 pb-4">
            {enterprise?.logo_url && (
              <img 
                src={`${import.meta.env.VITE_API_URL?.replace("/api", "")}${enterprise.logo_url}`}
                alt="Logo"
                className="h-16 mx-auto mb-2 object-contain"
              />
            )}
            <h1 className="text-2xl font-black uppercase text-slate-900">
              {enterprise?.name || "MON ENTREPRISE"}
            </h1>
            <p className="text-sm font-semibold text-slate-700">
              🏪 {activeShop?.name} - {activeShop?.ville}
            </p>
            <p className="text-xs text-slate-500">
              📞 {activeShop?.phone_number || enterprise?.phone_number || ""}
              {enterprise?.email && ` | ✉️ ${enterprise.email}`}
            </p>
            {enterprise?.niu && (
              <p className="text-xs text-slate-500">NIU : {enterprise.niu}</p>
            )}
            {enterprise?.legal_mention && (
              <p className="text-xs text-slate-500 italic">{enterprise.legal_mention}</p>
            )}
          </div>

          {/* Infos Document */}
          <div className="flex justify-between text-sm">
            <div>
              <p className="text-xs text-slate-400 uppercase font-bold">Facturé à</p>
              <p className="font-semibold text-slate-800">{getCustomerName()}</p>
              {getCustomer()?.niu && (
                <p className="text-xs text-slate-500">NIU : {getCustomer().niu}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400 uppercase font-bold">Détails</p>
              <p className="font-mono font-semibold text-slate-800">#{sale.order_number}</p>
              {sale.source_quote_number && (
                <p className="text-xs text-slate-500">Issu du devis : {sale.source_quote_number}</p>
              )}
              <p className="text-xs text-slate-500">{new Date(sale.confirmed_at).toLocaleDateString("fr-FR")}</p>
            </div>
          </div>

          {/* Tableau des articles */}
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
                  <td className="py-2 text-slate-800">{getProductName(item.product_id)}</td>
                  <td className="py-2 text-center text-slate-600">{Number(item.quantity)}</td>
                  <td className="py-2 text-right text-slate-600">{Number(item.unit_price).toLocaleString("fr-FR")}</td>
                  <td className="py-2 text-right font-medium text-slate-900">{Number(item.line_total).toLocaleString("fr-FR")}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totaux */}
          <div className="border-t border-slate-300 pt-3 flex flex-col items-end space-y-1">
            <div className="flex justify-between w-48 text-sm text-slate-600">
              <span>Sous-total</span>
              <span>{Number(sale.subtotal).toLocaleString("fr-FR")} F</span>
            </div>
            {Number(sale.discount_amount) > 0 && (
              <div className="flex justify-between w-48 text-sm text-slate-600">
                <span>Remise</span>
                <span>-{Number(sale.discount_amount).toLocaleString("fr-FR")} F</span>
              </div>
            )}
            <div className="flex justify-between w-48 text-lg font-black text-slate-900 pt-2 border-t border-slate-200 mt-2">
              <span>TOTAL</span>
              <span>{Number(sale.total_amount).toLocaleString("fr-FR")} XAF</span>
            </div>
            <div className="flex justify-between w-48 text-sm font-medium text-emerald-600">
              <span>Payé</span>
              <span>{Number(sale.amount_paid).toLocaleString("fr-FR")} XAF</span>
            </div>
          </div>

          <div className="text-center text-xs text-slate-400 pt-4 border-t border-slate-100">
            <p>Vendeur : {user?.name} ({user?.role})</p>
            <p className="text-center text-xs font-bold text-slate-700 uppercase tracking-wide">
              Facture Normalisée
            </p>
            <p className="mt-1 font-semibold">Merci de votre visite !</p>
          </div>
        </div>

        {/* Actions toujours visibles en bas (cachées à l'impression) */}
        <div className="flex flex-col gap-2 pt-4 mt-4 border-t border-slate-200 shrink-0 no-print">
          <div className="flex gap-2">
            <button
              onClick={sendWhatsAppInvoice}
              className="flex-1 py-2 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition"
            >
              📱 Envoyer sur WhatsApp
            </button>
            <button
              onClick={copyPublicLink}
              className="flex-1 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-sm font-medium hover:bg-blue-100 transition"
            >
              🔗 Copier le lien
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="flex-1 py-2 bg-slate-800 text-white rounded-xl text-sm font-medium hover:bg-slate-900 transition"
            >
              🖨️ Enregistrer en PDF
            </button>
            <button
              onClick={onClose}
              className="flex-1 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 transition"
            >
              Nouvelle vente
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}