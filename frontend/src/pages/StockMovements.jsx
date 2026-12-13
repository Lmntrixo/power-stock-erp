import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";
import ProductPicker from "../components/ProductPicker";
import { formatQty } from "../utils/format";

const MOVEMENT_CONFIG = {
  purchase_receipt: { label: "Achat reçu", color: "text-[#00875A] bg-emerald-50" },
  sale:             { label: "Vente",      color: "text-[#B42318] bg-red-50" },
  adjustment:       { label: "Ajustement", color: "text-[#1D4ED8] bg-blue-50" },
  loss:             { label: "Perte",      color: "text-[#B42318] bg-red-50" },
  transfer_in:      { label: "Transfert entrant", color: "text-[#00875A] bg-emerald-50" },
  transfer_out:     { label: "Transfert sortant", color: "text-[#B42318] bg-red-50" },
  customer_return:  { label: "Retour client",     color: "text-[#00875A] bg-emerald-50" },
  supplier_return:  { label: "Retour fourn.",     color: "text-[#B42318] bg-red-50" },
};

export default function StockMovements() {
  const { activeShopId } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialProductId = searchParams.get("product_id") || "";
  const [productId, setProductId] = useState(initialProductId);
  const [movementType, setMovementType] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [movements, setMovements] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    apiFetch("/products?limit=500").then(setProducts).catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeShopId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ shop_id: activeShopId, limit: "200" });
        if (productId) params.append("product_id", productId);
        if (movementType) params.append("movement_type", movementType);
        if (fromDate) params.append("from_date", new Date(fromDate).toISOString());
        if (toDate) params.append("to_date", new Date(toDate).toISOString());

        const data = await apiFetch(`/stock-movements?${params}`);
        if (!cancelled) {
          const sorted = [...data].sort(
            (a, b) => new Date(a.occurred_at) - new Date(b.occurred_at)
          );
          setMovements(sorted);
        }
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
  }, [activeShopId, productId, movementType, fromDate, toDate, refreshKey]);

  function getProduct(id) {
    return products.find((p) => p.id === id);
  }

  function formatDate(iso) {
    const d = new Date(iso);
    return (
      d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) +
      " " +
      d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    );
  }

  const selectedProduct = productId ? getProduct(productId) : null;

  const balances = {};
  const movementsWithBalance = movements.map((m) => {
    const pid = m.product_id;
    balances[pid] = (balances[pid] || 0) + Number(m.quantity);
    return { ...m, runningBalance: balances[pid] };
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#11201B] text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          Retour
        </button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-bold text-[#11201B]">
            {selectedProduct
              ? `Historique : ${selectedProduct.name}`
              : "Journal des mouvements"}
          </h1>
          {selectedProduct && (
            <p className="text-xs text-slate-500">SKU : {selectedProduct.sku}</p>
          )}
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums">
          {movements.length} mouvement(s) affiché(s)
        </span>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-2">
        <ProductPicker
          products={products}
          value={productId}
          onChange={setProductId}
          placeholder="Rechercher un produit..."
        />

        <select
          value={movementType}
          onChange={(e) => setMovementType(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#00875A]"
        >
          <option value="">Tous les types</option>
          {Object.entries(MOVEMENT_CONFIG).map(([key, cfg]) => (
            <option key={key} value={key}>
              {cfg.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2 text-sm bg-white border border-slate-200 rounded-lg px-3 py-1.5">
          <span className="text-slate-500 text-xs">Du</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="bg-transparent text-sm focus:outline-none"
          />
          <span className="text-slate-500 text-xs">au</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="bg-transparent text-sm focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setRefreshKey((k) => k + 1)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00875A] hover:bg-[#047857] text-white text-sm font-medium transition"
        >
          <Search className="w-4 h-4" strokeWidth={1.75} />
          Rechercher
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#B42318] text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Chargement...</div>
        ) : movementsWithBalance.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Aucun mouvement trouvé.
          </div>
        ) : (
          <>
            {/* Tableau PC */}
            <table className="hidden md:table w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Date</th>
                  <th className="text-left px-4 py-2.5">Produit</th>
                  <th className="text-left px-4 py-2.5">Type</th>
                  <th className="text-right px-4 py-2.5">Quantité</th>
                  <th className="text-right px-4 py-2.5">Solde</th>
                  <th className="text-left px-4 py-2.5">Motif / Réf.</th>
                </tr>
              </thead>
              <tbody>
                {movementsWithBalance.map((m) => {
                  const cfg = MOVEMENT_CONFIG[m.movement_type] || {
                    label: m.movement_type,
                    color: "bg-slate-100 text-slate-700",
                  };
                  const product = getProduct(m.product_id);
                  const isNegative = Number(m.quantity) < 0;

                  return (
                    <tr key={m.id} className="border-t border-slate-100">
                      <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-slate-500">
                        {formatDate(m.occurred_at)}
                      </td>
                      <td className="px-4 py-2.5">
                        {product ? (
                          <>
                            <div className="font-medium text-[#11201B] text-xs">
                              {product.name}
                            </div>
                            <div className="text-xs text-slate-500">{product.sku}</div>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${cfg.color}`}
                        >
                          {cfg.label}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                          isNegative ? "text-[#B42318]" : "text-[#00875A]"
                        }`}
                      >
                        {Number(m.quantity) > 0 ? "+" : ""}
                        {formatQty(m.quantity)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-700 tabular-nums">
                        {formatQty(m.runningBalance)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        <div>{m.reason || m.reference_type || "—"}</div>
                        {m.reference_number && (
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {m.reference_number}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Cartes Mobile */}
            <div className="md:hidden divide-y divide-slate-100">
              {movementsWithBalance.map((m) => {
                const cfg = MOVEMENT_CONFIG[m.movement_type] || {
                  label: m.movement_type,
                  color: "bg-slate-100 text-slate-700",
                };
                const product = getProduct(m.product_id);
                const isNegative = Number(m.quantity) < 0;

                return (
                  <div key={m.id} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${cfg.color}`}
                      >
                        {cfg.label}
                      </span>
                      <span
                        className={`font-bold text-sm tabular-nums ${
                          isNegative ? "text-[#B42318]" : "text-[#00875A]"
                        }`}
                      >
                        {Number(m.quantity) > 0 ? "+" : ""}
                        {formatQty(m.quantity)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-[#11201B] font-medium">
                        {product ? product.name : "—"}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        Solde :{" "}
                        <span className="font-bold text-[#11201B]">
                          {formatQty(m.runningBalance)}
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>{formatDate(m.occurred_at)}</span>
                      <span className="truncate max-w-[50%] text-right">
                        {m.reference_number || m.reason || m.reference_type || "—"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}