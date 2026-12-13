import { useState, useEffect, useDeferredValue } from "react";
import { useLocation } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  ShoppingCart,
  UserPlus,
  Plus,
  Minus,
  Check,
  Wallet,
  Store,
  Phone,
  Mail,
  Share2,
  Link,
  Printer,
  XCircle,
  X,
  ChevronUp,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiFetch } from "../api/client";
import { formatQty } from "../utils/format";

export default function Caisse() {
  const { activeShopId } = useAuth();
  const location = useLocation();
  const [sourceQuoteId, setSourceQuoteId] = useState(null);

  const [showNewClient, setShowNewClient] = useState(false);
  const [newClient, setNewClient] = useState({ name: "", phone: "" });

  // === État catalogue ===
  const [products, setProducts] = useState([]);
  const [stockByProduct, setStockByProduct] = useState({});
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");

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
  // Contrôle l'ouverture du tiroir panier sur mobile
  const [showMobileCart, setShowMobileCart] = useState(false);

  // === État Session Caisse ===
  const [currentSession, setCurrentSession] = useState(null);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [initialAmount, setInitialAmount] = useState("0");
  const [countedAmount, setCountedAmount] = useState("");

  // Chargement initial : produits + stock + clients + session de caisse + catégories
  useEffect(() => {
    if (!activeShopId) return;
    let cancelled = false;

    async function load() {
      try {
        const [prods, stock, custs, session, cats] = await Promise.all([
          apiFetch("/products?limit=500"),
          apiFetch(`/stock?shop_id=${activeShopId}`),
          apiFetch("/customers"),
          apiFetch(`/cash-sessions/current?shop_id=${activeShopId}`),
          apiFetch("/categories"),
        ]);
        if (!cancelled) {
          setProducts(prods);
          setCategories(cats);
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
    return () => {
      cancelled = true;
    };
  }, [activeShopId]);

  // Remplit automatiquement le panier si l'on arrive depuis un devis accepté
  useEffect(() => {
    if (location.state?.quoteItems && products.length > 0) {
      const items = location.state.quoteItems;
      const newCart = items
        .map((qi) => {
          const prod = products.find((p) => p.id === qi.product_id);
          if (!prod) return null;
          return {
            product: prod,
            quantity: Number(qi.quantity),
            unit_price: Number(qi.unit_price),
          };
        })
        .filter(Boolean);

      setCart(newCart);
      if (location.state.customerId) setCustomerId(location.state.customerId);
      if (location.state.quoteId) setSourceQuoteId(location.state.quoteId);

      window.history.replaceState({}, document.title);
    }
  }, [location.state, products]);

  async function handleOpenSession() {
    try {
      await apiFetch("/cash-sessions/open", {
        method: "POST",
        body: JSON.stringify({
          shop_id: activeShopId,
          initial_amount: Number(initialAmount),
        }),
      });
      setShowOpenModal(false);
      const data = await apiFetch(`/cash-sessions/current?shop_id=${activeShopId}`);
      setCurrentSession(data);
    } catch (err) {
      alert(err.message);
    }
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
    } catch (err) {
      alert(err.message);
    }
  }

  const filteredProducts = products.filter((p) => {
    const term = deferredSearch.trim().toLowerCase();
    const matchesSearch =
      !term ||
      p.name.toLowerCase().includes(term) ||
      p.sku.toLowerCase().includes(term);
    const matchesCategory = !selectedCategory || p.category_id === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  function addToCart(product) {
    const stockAvailable = stockByProduct[product.id] || 0;
    const inCart = cart.find((item) => item.product.id === product.id);
    const currentQty = inCart ? inCart.quantity : 0;

    if (currentQty + 1 > stockAvailable) {
      setError(`Stock insuffisant pour "${product.name}" (disponible : ${stockAvailable})`);
      return;
    }
    setError("");

    if (inCart) {
      setCart(
        cart.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        )
      );
    } else {
      setCart([...cart, { product, quantity: 1, unit_price: Number(product.sale_price) }]);
    }
  }

  function updateQty(productId, newQty) {
    const stockAvailable = stockByProduct[productId] || 0;
    if (newQty <= 0) {
      const nextCart = cart.filter((item) => item.product.id !== productId);
      setCart(nextCart);
      if (nextCart.length === 0) setShowMobileCart(false);
      return;
    }
    if (newQty > stockAvailable) {
      setError(`Stock insuffisant (disponible : ${stockAvailable})`);
      return;
    }
    setError("");
    setCart(
      cart.map((item) =>
        item.product.id === productId ? { ...item, quantity: newQty } : item
      )
    );
  }

  const subtotal = cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const total = subtotal - discountAmount;
  const totalItemsCount = cart.reduce((sum, item) => sum + Number(item.quantity), 0);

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

      if (sourceQuoteId) {
        await apiFetch(`/quotes/${sourceQuoteId}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: "converted" }),
        });
        setSourceQuoteId(null);
      }

      setCurrentSale(fullSale);
      setShowMobileCart(false); // Ferme le tiroir mobile avant d'ouvrir l'encaissement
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

  async function handlePaymentComplete() {
    try {
      if (currentSale?.id) {
        const updatedSale = await apiFetch(`/sales/${currentSale.id}`);
        setCurrentSale(updatedSale);
      }
    } catch (err) {
      console.error(err);
    }
    setShowPayment(false);
    setShowReceipt(true);
    apiFetch(`/cash-sessions/current?shop_id=${activeShopId}`)
      .then(setCurrentSession)
      .catch(console.error);
  }

  async function handleCancelUnpaidSale() {
    if (!currentSale) return;
    if (
      !confirm(
        `Annuler la vente #${currentSale.order_number} et remettre les articles en stock ?`
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/sales/${currentSale.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Annulation en caisse avant paiement" }),
      });
      setShowPayment(false);
      setCurrentSale(null);

      const newStock = await apiFetch(`/stock?shop_id=${activeShopId}`);
      const stockMap = {};
      newStock.forEach((s) => {
        stockMap[s.product_id] = Number(s.quantity);
      });
      setStockByProduct(stockMap);
    } catch (err) {
      alert(err.message);
    }
  }

  function handleCloseReceipt() {
    setShowReceipt(false);
    setCurrentSale(null);
  }

  // Contenu réutilisable du panier (partagé entre colonne PC et tiroir mobile)
  function renderCartContent() {
    return (
      <>
        <div className="flex gap-2 mb-3">
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          >
            <option value="">Client passage (anonyme)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowNewClient(true)}
            className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-200 transition"
            title="Créer un client"
          >
            <UserPlus className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {showNewClient && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 mb-3">
            <input
              placeholder="Nom du client"
              value={newClient.name}
              onChange={(e) => setNewClient({ ...newClient, name: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-200 bg-white rounded text-sm"
            />
            <input
              placeholder="Téléphone (optionnel)"
              value={newClient.phone}
              onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-200 bg-white rounded text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (!newClient.name) return;
                  try {
                    const created = await apiFetch("/customers", {
                      method: "POST",
                      body: JSON.stringify({ ...newClient, is_active: true }),
                    });
                    setCustomers([...customers, created]);
                    setCustomerId(created.id);
                    setShowNewClient(false);
                    setNewClient({ name: "", phone: "" });
                  } catch (err) {
                    alert(err.message);
                  }
                }}
                className="flex-1 bg-[#00875A] hover:bg-[#047857] text-white rounded py-1.5 text-xs font-medium"
              >
                Créer
              </button>
              <button
                type="button"
                onClick={() => setShowNewClient(false)}
                className="flex-1 bg-slate-200 text-slate-700 rounded py-1.5 text-xs font-medium"
              >
                Annuler
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2.5 mb-3">
          {cart.length === 0 ? (
            <div className="text-center text-sm text-slate-400 py-8">Panier vide</div>
          ) : (
            cart.map((item) => (
              <div key={item.product.id} className="border-b border-slate-100 pb-2.5">
                <div className="font-medium text-sm text-[#11201B]">{item.product.name}</div>
                <div className="flex items-center justify-between mt-1.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(item.product.id, item.quantity - 1)}
                      className="w-7 h-7 rounded bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200"
                      aria-label="Diminuer"
                    >
                      <Minus className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                    <span className="w-8 text-center text-sm font-medium tabular-nums">
                      {formatQty(item.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.product.id, item.quantity + 1)}
                      className="w-7 h-7 rounded bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200"
                      aria-label="Augmenter"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  </div>
                  <span className="font-semibold text-sm text-[#11201B] tabular-nums">
                    {(item.quantity * item.unit_price).toLocaleString("fr-FR")} XAF
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-slate-200 pt-3 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Sous-total</span>
              <span className="font-medium tabular-nums">
                {subtotal.toLocaleString("fr-FR")} XAF
              </span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-600">Remise</span>
              <input
                type="number"
                min="0"
                max={subtotal}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
                className="w-24 px-2 py-1 text-right border border-slate-200 rounded text-sm tabular-nums"
              />
            </div>
            <div className="flex justify-between text-base font-bold border-t pt-2">
              <span>TOTAL</span>
              <span className="text-[#00875A] tabular-nums">
                {total.toLocaleString("fr-FR")} XAF
              </span>
            </div>
            <button
              type="button"
              onClick={handleValidate}
              disabled={loading || !currentSession}
              className="w-full py-3 rounded-xl bg-[#00875A] hover:bg-[#047857] text-white font-semibold disabled:opacity-50 mt-2 flex items-center justify-center gap-2 transition"
            >
              <Check className="w-4 h-4" strokeWidth={2} />
              {loading
                ? "Validation..."
                : !currentSession
                ? "Caisse fermée"
                : "Valider la vente"}
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Bandeau d'état de la caisse */}
      <div className="w-full">
        {!currentSession ? (
          <div className="bg-amber-50 border border-amber-200 text-[#8A4B08] p-3.5 rounded-xl flex flex-wrap justify-between items-center gap-3 shadow-sm">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <p className="font-bold text-sm">Caisse fermée</p>
                <p className="text-xs opacity-90">
                  Ouvrez la caisse pour encaisser des ventes.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowOpenModal(true)}
              className="px-4 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-lg font-medium text-sm transition"
            >
              Ouvrir la caisse
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3.5 rounded-xl flex flex-wrap justify-between items-center gap-3 shadow-sm">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="w-5 h-5 text-[#00875A] shrink-0 mt-0.5"
                strokeWidth={1.75}
              />
              <div>
                <p className="font-bold text-sm">Caisse ouverte</p>
                <p className="text-xs text-emerald-800">
                  Depuis{" "}
                  {new Date(currentSession.session.opened_at).toLocaleTimeString("fr-FR")} •
                  Attendu en tiroir :{" "}
                  <strong className="tabular-nums">
                    {Number(currentSession.expected_in_drawer).toLocaleString("fr-FR")} XAF
                  </strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCountedAmount(currentSession.expected_in_drawer.toString());
                setShowCloseModal(true);
              }}
              className="px-4 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-lg font-medium text-sm transition"
            >
              Fermer la caisse
            </button>
          </div>
        )}
      </div>

      {/* Grille principale : Catalogue à gauche + Panier fixe à droite sur PC */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 flex-1">
        {/* Colonne gauche : recherche + catégories + grille produits */}
        {/* pb-20 sur mobile si le panier contient des articles pour éviter que la barre flottante masque les derniers produits */}
        <div className={`space-y-4 ${cart.length > 0 ? "pb-20 lg:pb-0" : ""}`}>
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.75}
            />
            <input
              type="search"
              placeholder="Rechercher un produit par nom ou SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
              autoFocus
            />
          </div>

          {/* Filtres rapides par catégorie (scrollbar masquée proprement) */}
          {categories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setSelectedCategory("")}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition ${
                  selectedCategory === ""
                    ? "bg-[#00875A] text-white border-[#00875A]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Tout
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition ${
                    selectedCategory === cat.id
                      ? "bg-[#00875A] text-white border-[#00875A]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#B42318] text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {filteredProducts.map((product) => {
              const stock = stockByProduct[product.id] || 0;
              const isOutOfStock = stock <= 0;
              const inCartItem = cart.find((c) => c.product.id === product.id);
              const qtyInCart = inCartItem ? Number(inCartItem.quantity) : 0;

              return (
                <div
                  key={product.id}
                  onClick={() => {
                    if (!isOutOfStock) addToCart(product);
                  }}
                  role="button"
                  tabIndex={isOutOfStock ? -1 : 0}
                  onKeyDown={(e) => {
                    if (!isOutOfStock && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      addToCart(product);
                    }
                  }}
                  className={`text-left p-3.5 rounded-xl border transition select-none flex flex-col justify-between ${
                    isOutOfStock
                      ? "bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed"
                      : qtyInCart > 0
                      ? "bg-emerald-50/40 border-[#00875A] shadow-sm cursor-pointer"
                      : "bg-white border-slate-200 hover:border-[#00875A] hover:shadow-sm cursor-pointer"
                  }`}
                >
                  <div>
                    <div className="font-semibold text-[#11201B] text-sm truncate">
                      {product.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">SKU : {product.sku}</div>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[#00875A] text-sm tabular-nums">
                        {Number(product.sale_price).toLocaleString("fr-FR")} XAF
                      </span>
                      <span className="text-xs text-slate-600 tabular-nums">
                        Stock : {stock}
                      </span>
                    </div>

                    {/* Contrôles rapides - / + directement sur la carte si le produit est dans le panier */}
                    {qtyInCart > 0 && (
                      <div
                        className="flex items-center justify-between bg-white border border-emerald-200 rounded-lg px-1.5 py-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => updateQty(product.id, qtyInCart - 1)}
                          className="w-7 h-7 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center"
                          aria-label="Diminuer la quantité"
                        >
                          <Minus className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                        <span className="text-xs font-bold text-[#00875A] tabular-nums">
                          {formatQty(qtyInCart)} au panier
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(product.id, qtyInCart + 1)}
                          className="w-7 h-7 rounded bg-[#00875A] hover:bg-[#047857] text-white flex items-center justify-center"
                          aria-label="Augmenter la quantité"
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Colonne droite : Panier fixe uniquement sur PC (lg et +) */}
        <aside className="hidden lg:flex bg-white rounded-xl border border-slate-200 p-4 flex-col lg:sticky lg:top-4 lg:h-[calc(100vh-160px)]">
          <h2 className="font-display font-bold text-[#11201B] mb-3 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#00875A]" strokeWidth={1.75} />
            Panier
          </h2>
          {renderCartContent()}
        </aside>
      </div>

      {/* ==================== BARRE FLOTTANTE MOBILE ==================== */}
      {/* Visible uniquement sur mobile/tablette (< lg) dès qu'il y a au moins 1 article */}
      {cart.length > 0 && !showMobileCart && (
        <div className="lg:hidden fixed bottom-[68px] left-3 right-3 z-30">
          <button
            type="button"
            onClick={() => setShowMobileCart(true)}
            className="w-full bg-[#11201B] text-white rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between gap-3"
          >
            <div className="text-left">
              <div className="text-[11px] text-slate-300">
                {formatQty(totalItemsCount)}{" "}
                {totalItemsCount > 1 ? "articles" : "article"}
              </div>
              <div className="font-display text-base font-bold tabular-nums">
                {total.toLocaleString("fr-FR")} XAF
              </div>
            </div>
            <span className="px-4 py-2 rounded-xl bg-[#00875A] text-white text-sm font-semibold inline-flex items-center gap-1.5">
              Voir & Encaisser
              <ChevronUp className="w-4 h-4" strokeWidth={2} />
            </span>
          </button>
        </div>
      )}

      {/* ==================== TIROIR PANIER MOBILE (BOTTOM SHEET) ==================== */}
      {showMobileCart && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/50 flex items-end">
          <div className="bg-white w-full rounded-t-2xl p-4 max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200">
              <h2 className="font-display font-bold text-[#11201B] flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#00875A]" strokeWidth={1.75} />
                Panier ({formatQty(totalItemsCount)})
              </h2>
              <button
                type="button"
                onClick={() => setShowMobileCart(false)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-600"
                aria-label="Fermer le panier"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
            {renderCartContent()}
          </div>
        </div>
      )}

      {/* Modales Paiement & Ticket */}
      {showPayment && currentSale && (
        <PaymentModal
          sale={currentSale}
          onComplete={handlePaymentComplete}
          onCancelSale={handleCancelUnpaidSale}
          onClose={() => setShowPayment(false)}
        />
      )}

      {showReceipt && currentSale && (
        <ReceiptModal
          sale={currentSale}
          products={products}
          customers={customers}
          onClose={handleCloseReceipt}
        />
      )}

      {/* Modale Ouverture Caisse */}
      {showOpenModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <h2 className="font-display text-lg font-bold text-[#11201B]">Ouvrir la caisse</h2>
            <p className="text-xs text-slate-600">
              Saisissez le montant en espèces présent dans le tiroir avant de commencer.
            </p>
            <div>
              <label className="text-xs font-medium text-slate-600">
                Fond de caisse (XAF)
              </label>
              <input
                type="number"
                value={initialAmount}
                onChange={(e) => setInitialAmount(e.target.value)}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-lg font-bold tabular-nums"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOpenModal(false)}
                className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleOpenSession}
                className="flex-1 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-lg text-sm font-bold"
              >
                Ouvrir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale Fermeture Caisse */}
      {showCloseModal && currentSession && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <h2 className="font-display text-lg font-bold text-[#11201B]">Clôture de caisse</h2>

            <div className="bg-slate-50 p-3 rounded-xl text-sm space-y-1.5">
              <div className="flex justify-between">
                <span>Fond initial :</span>
                <span className="tabular-nums">
                  {Number(currentSession.session.initial_amount).toLocaleString("fr-FR")} F
                </span>
              </div>
              <div className="flex justify-between text-[#00875A]">
                <span>+ Ventes espèces :</span>
                <span className="tabular-nums">
                  {Number(currentSession.cash_sales).toLocaleString("fr-FR")} F
                </span>
              </div>
              <div className="flex justify-between text-[#B42318]">
                <span>- Dépenses espèces :</span>
                <span className="tabular-nums">
                  {Number(currentSession.cash_expenses).toLocaleString("fr-FR")} F
                </span>
              </div>
              <div className="flex justify-between font-bold border-t pt-1.5 mt-1 text-base">
                <span>Attendu en tiroir :</span>
                <span className="tabular-nums">
                  {Number(currentSession.expected_in_drawer).toLocaleString("fr-FR")} F
                </span>
              </div>
            </div>

            <div className="bg-blue-50/70 border border-blue-100 p-3 rounded-xl text-xs space-y-1">
              <p className="font-semibold text-slate-700 mb-1">
                Encaissements digitaux (hors tiroir)
              </p>
              <div className="flex justify-between text-slate-600">
                <span>MTN MoMo :</span>
                <span className="font-medium tabular-nums">
                  {Number(currentSession.mtn_momo_sales || 0).toLocaleString("fr-FR")} F
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Orange Money :</span>
                <span className="font-medium tabular-nums">
                  {Number(currentSession.orange_money_sales || 0).toLocaleString("fr-FR")} F
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Virements / Autres :</span>
                <span className="font-medium tabular-nums">
                  {(
                    Number(currentSession.bank_sales || 0) +
                    Number(currentSession.other_sales || 0)
                  ).toLocaleString("fr-FR")}{" "}
                  F
                </span>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600">
                Montant réellement compté (XAF)
              </label>
              <input
                type="number"
                value={countedAmount}
                onChange={(e) => setCountedAmount(e.target.value)}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-lg font-bold tabular-nums"
              />
            </div>

            {countedAmount && (
              <div
                className={`p-2.5 rounded-lg text-center text-sm font-bold tabular-nums ${
                  Number(countedAmount) === Number(currentSession.expected_in_drawer)
                    ? "bg-emerald-50 text-[#00875A]"
                    : Number(countedAmount) > Number(currentSession.expected_in_drawer)
                    ? "bg-blue-50 text-[#1D4ED8]"
                    : "bg-red-50 text-[#B42318]"
                }`}
              >
                Écart :{" "}
                {(
                  Number(countedAmount) - Number(currentSession.expected_in_drawer)
                ).toLocaleString("fr-FR")}{" "}
                XAF
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCloseModal(false)}
                className="flex-1 py-2 bg-slate-100 rounded-lg text-sm font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleCloseSession}
                className="flex-1 py-2 bg-[#B42318] text-white rounded-lg text-sm font-bold"
              >
                Confirmer la clôture
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Composant PaymentModal : gestion du paiement multi-modes
// ============================================================
function PaymentModal({ sale, onComplete, onCancelSale, onClose }) {
  const [method, setMethod] = useState("cash");
  const [amount, setAmount] = useState("");
  const [providerRef, setProviderRef] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [payments, setPayments] = useState([]);

  const total = Number(sale.total_amount);
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const remaining = total - paid;

  const methodLabels = {
    cash: "Espèces",
    mtn_momo: "MTN MoMo",
    orange_money: "Orange Money",
    bank: "Virement",
    other: "Autre",
  };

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
        <h2 className="font-display text-lg font-bold text-[#11201B] flex items-center gap-2">
          <Wallet className="w-5 h-5 text-[#00875A]" strokeWidth={1.75} />
          Encaissement
        </h2>

        <div className="bg-slate-50 rounded-xl p-3 text-sm space-y-1">
          <div className="flex justify-between">
            <span>Total à payer</span>
            <span className="font-bold tabular-nums">{total.toLocaleString("fr-FR")} XAF</span>
          </div>
          <div className="flex justify-between">
            <span>Déjà payé</span>
            <span className="tabular-nums">{paid.toLocaleString("fr-FR")} XAF</span>
          </div>
          <div className="flex justify-between font-bold text-[#00875A] border-t pt-2 mt-2">
            <span>Reste à payer</span>
            <span className="tabular-nums">{remaining.toLocaleString("fr-FR")} XAF</span>
          </div>
        </div>

        {payments.length > 0 && (
          <div className="space-y-1">
            {payments.map((p, i) => (
              <div
                key={i}
                className="flex justify-between text-sm bg-emerald-50 text-emerald-900 px-3 py-1.5 rounded-lg"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#00875A]" strokeWidth={2} />
                  {methodLabels[p.method] || p.method}
                </span>
                <span className="font-medium tabular-nums">
                  {Number(p.amount).toLocaleString("fr-FR")} XAF
                </span>
              </div>
            ))}
          </div>
        )}

        {remaining > 0 && (
          <form onSubmit={handleAddPayment} className="space-y-3 border-t pt-3">
            {error && (
              <div className="p-2 bg-red-50 text-[#B42318] text-xs rounded-lg">{error}</div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-600">Mode de paiement</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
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
              <label className="text-xs font-medium text-slate-600">Montant (XAF)</label>
              <input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Max ${remaining}`}
                className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm tabular-nums"
              />
            </div>

            {(method === "mtn_momo" || method === "orange_money") && (
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Référence transaction
                </label>
                <input
                  value={providerRef}
                  onChange={(e) => setProviderRef(e.target.value)}
                  placeholder="Ex: MP261201..."
                  className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Saisie manuelle du montant et de la référence pour le suivi en caisse. Le paiement par QR Code sera disponible dans le plan Pro.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 rounded-lg bg-[#11201B] text-white text-sm font-medium disabled:opacity-50"
            >
              + Ajouter ce paiement
            </button>
          </form>
        )}

        <div className="flex flex-col gap-2 pt-2 border-t">
          {remaining <= 0 ? (
            <button
              type="button"
              onClick={onComplete}
              className="w-full py-3 rounded-xl bg-[#00875A] hover:bg-[#047857] text-white font-semibold flex items-center justify-center gap-2 transition"
            >
              <Check className="w-4 h-4" strokeWidth={2} />
              Terminer & Afficher le ticket
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm transition"
              >
                Payer plus tard (laisser la vente ouverte)
              </button>

              {payments.length === 0 && onCancelSale && (
                <button
                  type="button"
                  onClick={onCancelSale}
                  className="w-full py-2 rounded-xl bg-red-50 hover:bg-red-100 text-[#B42318] border border-red-200 text-sm font-medium inline-flex items-center justify-center gap-1.5 transition"
                >
                  <XCircle className="w-4 h-4" strokeWidth={1.75} />
                  Annuler la vente (remettre en stock)
                </button>
              )}
            </>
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
    const text = `Bonjour, voici votre facture *${sale.order_number}*.\nMontant : *${Number(
      sale.total_amount
    ).toLocaleString("fr-FR")} XAF*.\nVoir la facture : ${window.location.origin}/facture/${
      sale.id
    }`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 print:static print:bg-transparent print:p-0">
      <div className="print-area bg-white rounded-2xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl print:max-h-none print:shadow-none print:p-0">
        <div className="overflow-y-auto flex-1 space-y-6 pr-1 print:overflow-visible">
          <div className="text-center border-b-2 border-slate-200 pb-4">
            {enterprise?.logo_url && (
              <img
              
                src={`${import.meta.env.VITE_API_URL?.replace("/api", "")}${
                  enterprise.logo_url
                }`}
                alt="Logo"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="h-16 mx-auto mb-2 object-contain"
              />
            )}
            <h1 className="font-display text-2xl font-bold uppercase text-[#11201B]">
              {enterprise?.name || "MON ENTREPRISE"}
            </h1>
            <p className="text-sm font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 mt-1">
              <Store className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
              {activeShop?.name} {activeShop?.ville ? `- ${activeShop.ville}` : ""}
            </p>
            <p className="text-xs text-slate-500 flex items-center justify-center gap-3 mt-1">
              {(activeShop?.phone_number || enterprise?.phone_number) && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" strokeWidth={1.75} />
                  {activeShop?.phone_number || enterprise?.phone_number}
                </span>
              )}
              {enterprise?.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3" strokeWidth={1.75} />
                  {enterprise.email}
                </span>
              )}
            </p>
            {enterprise?.niu && (
              <p className="text-xs text-slate-500 mt-1">NIU : {enterprise.niu}</p>
            )}
            {enterprise?.legal_mention && (
              <p className="text-xs text-slate-500 italic">{enterprise.legal_mention}</p>
            )}
          </div>

          <div className="flex justify-between text-sm">
            <div>
              <p className="text-xs text-slate-400 uppercase font-bold">Facturé à</p>
              <p className="font-semibold text-[#11201B]">{getCustomerName()}</p>
              {getCustomer()?.niu && (
                <p className="text-xs text-slate-500">NIU : {getCustomer().niu}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400 uppercase font-bold">Détails</p>
              <p className="font-mono font-semibold text-[#11201B]">#{sale.order_number}</p>
              {sale.source_quote_number && (
                <p className="text-xs text-slate-500">
                  Issu du devis : {sale.source_quote_number}
                </p>
              )}
              <p className="text-xs text-slate-500">
                {new Date(sale.confirmed_at).toLocaleDateString("fr-FR")}
              </p>
            </div>
          </div>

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
                  <td className="py-2 text-[#11201B]">{getProductName(item.product_id)}</td>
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

          <div className="text-center text-xs text-slate-400 pt-4 border-t border-slate-100">
            <p>
              Vendeur : {user?.name} ({user?.role})
            </p>
            <p className="text-center text-xs font-bold text-slate-700 uppercase tracking-wide mt-1">
              Facture Normalisée
            </p>
            <p className="mt-1 font-semibold">Merci de votre visite !</p>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-4 mt-4 border-t border-slate-200 shrink-0 no-print">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={sendWhatsAppInvoice}
              className="flex-1 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-xl text-sm font-medium transition inline-flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" strokeWidth={1.75} />
              Envoyer sur WhatsApp
            </button>
            <button
              type="button"
              onClick={copyPublicLink}
              className="flex-1 py-2 bg-blue-50 text-[#1D4ED8] border border-blue-200 rounded-xl text-sm font-medium hover:bg-blue-100 transition inline-flex items-center justify-center gap-1.5"
            >
              <Link className="w-4 h-4" strokeWidth={1.75} />
              Copier le lien
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 py-2 bg-[#11201B] text-white rounded-xl text-sm font-medium hover:opacity-90 transition inline-flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" strokeWidth={1.75} />
              Enregistrer en PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 bg-[#00875A] hover:bg-[#047857] text-white rounded-xl text-sm font-medium transition"
            >
              Nouvelle vente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}