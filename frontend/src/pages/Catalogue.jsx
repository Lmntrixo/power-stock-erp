import { useEffect, useState, useDeferredValue } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  AlertTriangle,
  Pencil,
  History,
  Plus,
  Download,
  Upload,
  Clock,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

// Calcule le nombre de jours restants avant péremption (null si pas de date)
function getDaysUntilExpiry(expiryDateStr) {
  if (!expiryDateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDateStr);
  exp.setHours(0, 0, 0, 0);
  return Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
}

// Affiche les badges métier (IMEI, Lot, Péremption, Garantie, Dimensions) de façon compacte
function AttributeBadges({ product }) {
  const attrs = product.attributes || {};
  if (
    !attrs.imei &&
    !attrs.condition &&
    !attrs.warranty_months &&
    !attrs.batch_number &&
    !attrs.expiry_date &&
    !attrs.dimensions
  ) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-1.5 mt-1 text-[11px]">
      {attrs.imei && (
        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
          IMEI : {attrs.imei}
        </span>
      )}
      {attrs.condition && (
        <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] font-medium">
          {attrs.condition}
        </span>
      )}
      {attrs.warranty_months && (
        <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#00875A] font-medium">
          Garantie {attrs.warranty_months} mois
        </span>
      )}
      {attrs.batch_number && (
        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
          Lot : {attrs.batch_number}
        </span>
      )}
      {attrs.expiry_date && (
        <span
          className={`px-2 py-0.5 rounded font-medium ${
            product.daysToExpiry <= 0
              ? "bg-red-50 text-[#B42318]"
              : product.daysToExpiry <= 30
              ? "bg-amber-50 text-[#8A4B08]"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          {product.daysToExpiry <= 0
            ? `Périmé (${new Date(attrs.expiry_date).toLocaleDateString("fr-FR")})`
            : product.daysToExpiry <= 30
            ? `Expire dans ${product.daysToExpiry} j`
            : `Exp : ${new Date(attrs.expiry_date).toLocaleDateString("fr-FR")}`}
        </span>
      )}
      {attrs.dimensions && (
        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
          {attrs.dimensions}
        </span>
      )}
    </div>
  );
}

export default function Catalogue() {
  const { user, activeShopId, enterprise } = useAuth();
  const navigate = useNavigate();

  const businessType = enterprise?.business_type || "shop";
  const supportsExpiry = businessType === "pharmacy" || businessType === "cosmetics";

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stockList, setStockList] = useState([]);

  const [fetchedShopId, setFetchedShopId] = useState(null);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [limit, setLimit] = useState(50);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [onlyExpiringSoon, setOnlyExpiringSoon] = useState(false);

  const canManage = user?.role === "owner" || user?.role === "manager";
  const loading = Boolean(activeShopId) && fetchedShopId !== activeShopId;
  const activeError =
    error && (error.shopId === null || error.shopId === activeShopId)
      ? error.message
      : "";

  useEffect(() => {
    let cancelled = false;
    async function loadBase() {
      try {
        const [productsData, categoriesData] = await Promise.all([
          apiFetch(`/products?limit=${limit}`),
          apiFetch("/categories"),
        ]);
        if (!cancelled) {
          setProducts(productsData);
          setCategories(categoriesData);
        }
      } catch (err) {
        if (!cancelled) {
          setError({
            shopId: null,
            message: err.message || "Impossible de charger le catalogue",
          });
        }
      }
    }
    loadBase();
    return () => {
      cancelled = true;
    };
  }, [limit]);

  useEffect(() => {
    if (!activeShopId) return;
    let cancelled = false;
    async function loadStock() {
      try {
        const stockData = await apiFetch(`/stock?shop_id=${activeShopId}`);
        if (!cancelled) {
          setStockList(stockData);
          setError(null);
          setFetchedShopId(activeShopId);
        }
      } catch (err) {
        if (!cancelled) {
          setError({
            shopId: activeShopId,
            message: err.message || "Impossible de charger le stock",
          });
          setFetchedShopId(activeShopId);
        }
      }
    }
    loadStock();
    return () => {
      cancelled = true;
    };
  }, [activeShopId]);

  const stockByProductId = {};
  for (const line of stockList) {
    stockByProductId[line.product_id] = line;
  }

  const filteredProducts = products
    .map((product) => {
      const stockLine = stockByProductId[product.id];
      const quantity = stockLine ? Number(stockLine.quantity) : 0;
      const threshold = Number(product.alert_threshold || 0);
      const isLowStock = stockLine ? stockLine.is_low_stock : quantity < threshold;
      const daysToExpiry = getDaysUntilExpiry(product.attributes?.expiry_date);

      return { ...product, quantity, isLowStock, daysToExpiry };
    })
    .filter((product) => {
      const term = deferredSearch.trim().toLowerCase();
      const attrs = product.attributes || {};
      const matchesSearch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        product.sku.toLowerCase().includes(term) ||
        (product.barcode && product.barcode.toLowerCase().includes(term)) ||
        (attrs.imei && String(attrs.imei).toLowerCase().includes(term)) ||
        (attrs.batch_number && String(attrs.batch_number).toLowerCase().includes(term));

      const matchesCategory =
        !selectedCategory || product.category_id === selectedCategory;

      const matchesLowStock = !onlyLowStock || product.isLowStock;

      const matchesExpiring =
        !onlyExpiringSoon ||
        (product.daysToExpiry !== null && product.daysToExpiry <= 30);

      return matchesSearch && matchesCategory && matchesLowStock && matchesExpiring;
    });

  if (!activeShopId) {
    return (
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-[#8A4B08] text-sm">
        Aucune boutique sélectionnée. Créez ou assignez une boutique pour voir le stock.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barre de recherche + Filtres */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.75}
          />
          <input
            type="search"
            placeholder={
              businessType === "phones"
                ? "Nom, SKU ou IMEI..."
                : supportsExpiry
                ? "Nom, SKU ou N° de lot..."
                : "Nom ou SKU..."
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-[#11201B] focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filtrer par catégorie"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          >
            <option value="">Toutes catégories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyLowStock(!onlyLowStock)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition ${
              onlyLowStock
                ? "bg-red-50 border-red-300 text-[#B42318]"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            Stock bas
          </button>

          {supportsExpiry && (
            <button
              type="button"
              onClick={() => setOnlyExpiringSoon(!onlyExpiringSoon)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition ${
                onlyExpiringSoon
                  ? "bg-amber-50 border-amber-300 text-[#8A4B08]"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Clock className="w-4 h-4" strokeWidth={1.75} />
              Péremption &lt; 30j
            </button>
          )}
        </div>
      </div>

      {activeError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[#B42318] text-sm">
          {activeError}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">
          Chargement du catalogue...
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
          Aucun produit trouvé.
        </div>
      ) : (
        <>
          {/* ==================== VUE DESKTOP : TABLEAU ==================== */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-2.5">Produit</th>
                  <th className="text-left px-4 py-2.5">SKU</th>
                  <th className="text-right px-4 py-2.5">Prix</th>
                  <th className="text-right px-4 py-2.5">Stock</th>
                  <th className="text-right px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#11201B]">
                        {product.name}{" "}
                        <span className="font-normal text-xs text-slate-400">
                          ({product.unit})
                        </span>
                      </div>
                      <AttributeBadges product={product} />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                      {product.sku}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-[#11201B] tabular-nums">
                      {Number(product.sale_price).toLocaleString("fr-FR")} F
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span
                        className={`inline-flex items-center justify-end gap-1.5 font-semibold ${
                          product.isLowStock ? "text-[#B42318]" : "text-[#00875A]"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            product.isLowStock ? "bg-[#B42318]" : "bg-[#00875A]"
                          }`}
                        />
                        {product.quantity}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/stock/ajuster/${product.id}`)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
                            >
                              Ajuster
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/catalogue/${product.id}/modifier`)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                              title="Modifier"
                            >
                              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/mouvements?product_id=${product.id}`)}
                          className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1D4ED8]"
                          title="Historique mouvements"
                        >
                          <History className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ==================== VUE MOBILE : CARTES ==================== */}
          <div className="md:hidden space-y-3">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-[#11201B] text-sm">
                      {product.name}
                    </h2>
                    <p className="text-xs text-slate-500">SKU : {product.sku}</p>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                    {product.unit}
                  </span>
                </div>

                <AttributeBadges product={product} />

                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-[#11201B] tabular-nums">
                    {Number(product.sale_price).toLocaleString("fr-FR")} XAF
                  </span>

                  <span
                    className={`font-semibold flex items-center gap-1.5 tabular-nums ${
                      product.isLowStock ? "text-[#B42318]" : "text-[#00875A]"
                    }`}
                  >
                    {product.isLowStock && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#B42318] inline-block" />
                    )}
                    Stock : {product.quantity}
                  </span>
                </div>

                <div className="flex gap-2 pt-1 border-t border-slate-100">
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate(`/stock/ajuster/${product.id}`)}
                        className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
                      >
                        ± Ajuster
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/catalogue/${product.id}/modifier`)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium inline-flex items-center gap-1"
                        title="Modifier"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/mouvements?product_id=${product.id}`)}
                    className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1D4ED8] text-xs font-medium inline-flex items-center gap-1"
                    title="Historique mouvements"
                  >
                    <History className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {products.length >= limit && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + 50)}
              className="w-full py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium text-sm hover:bg-slate-50"
            >
              Charger plus de produits ({products.length} chargés)
            </button>
          )}
        </>
      )}

      {canManage && (
        <button
          type="button"
          onClick={() => navigate("/catalogue/nouveau")}
          className="w-full py-3 rounded-xl bg-[#00875A] hover:bg-[#047857] text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition"
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          Nouveau produit
        </button>
      )}

      {/* Barre Import / Export CSV stylisée */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {canManage ? (
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#00875A] border border-emerald-200 text-sm font-semibold cursor-pointer transition">
            <Upload className="w-4 h-4" strokeWidth={1.75} />
            Importer CSV
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const formData = new FormData();
                formData.append("file", file);
                try {
                  const res = await apiFetch(`/products/import/csv?shop_id=${activeShopId}`, {
                    method: "POST",
                    body: formData,
                  });
                  alert(res.message);
                  window.location.reload();
                } catch (err) {
                  alert(err.message);
                }
              }}
            />
          </label>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={async () => {
            try {
              const token = localStorage.getItem("access_token");
              const baseUrl = import.meta.env.VITE_API_URL || "http://localhost:8000";
              const res = await fetch(`${baseUrl}/export?shop_id=${activeShopId}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
              });
              if (!res.ok) throw new Error("Erreur lors de l'export CSV");
              const csvText = await res.text();
              const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `stock_${activeShopId.slice(0, 8)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            } catch (err) {
              alert(err.message);
            }
          }}
          className="px-4 py-2.5 rounded-xl bg-[#11201B] hover:opacity-90 text-white text-sm font-semibold inline-flex items-center gap-2 transition"
        >
          <Download className="w-4 h-4" strokeWidth={1.75} />
          Exporter le stock
        </button>
      </div>
    </div>
  );
}