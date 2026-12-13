import { useEffect, useState, useDeferredValue } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  QrCode,
  AlertTriangle,
  Pencil,
  History,
  Plus,
  Upload,
  Download,
  SlidersHorizontal,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function Catalogue() {
  const { user, activeShopId } = useAuth();
  const navigate = useNavigate();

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

  const canManage = user?.role === "owner" || user?.role === "manager";
  const loading = Boolean(activeShopId) && fetchedShopId !== activeShopId;
  const activeError =
    error && (error.shopId === null || error.shopId === activeShopId)
      ? error.message
      : "";

  // Chargement des produits et catégories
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

  // Chargement du stock à chaque changement de boutique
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

      return {
        ...product,
        quantity,
        isLowStock,
      };
    })
    .filter((product) => {
      const term = deferredSearch.trim().toLowerCase();
      const matchesSearch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        product.sku.toLowerCase().includes(term) ||
        (product.barcode && product.barcode.toLowerCase().includes(term));

      const matchesCategory =
        !selectedCategory || product.category_id === selectedCategory;

      const matchesLowStock = !onlyLowStock || product.isLowStock;

      return matchesSearch && matchesCategory && matchesLowStock;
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
      {/* En-tête + bouton Nouveau produit sur PC */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-lg font-bold text-[#11201B]">Produits & Stock</h1>
        {canManage && (
          <button
            type="button"
            onClick={() => navigate("/catalogue/nouveau")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00875A] hover:bg-[#047857] text-white font-semibold text-sm transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            Nouveau produit
          </button>
        )}
      </div>

      {/* Barre de recherche et filtres */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.75}
          />
          <input
            type="search"
            placeholder="Rechercher par nom, SKU ou code-barres..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-[#11201B] focus:outline-none focus:ring-2 focus:ring-[#00875A]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <QrCode className="w-4 h-4" strokeWidth={1.75} />
            Scan
          </button>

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
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition ${
              onlyLowStock
                ? "bg-red-50 border-red-300 text-[#B42318]"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            Stock bas
          </button>
        </div>
      </div>

      {activeError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#B42318] text-sm">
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
          {/* Vue Mobile : cartes simples */}
          <div className="md:hidden space-y-3">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-[#11201B] text-sm truncate">
                      {product.name}
                    </h2>
                    <p className="text-xs text-slate-500">SKU : {product.sku}</p>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium shrink-0">
                    {product.unit}
                  </span>
                </div>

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
                      <span className="w-2 h-2 rounded-full bg-[#B42318] inline-block" />
                    )}
                    Stock : {product.quantity}
                  </span>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate(`/stock/ajuster/${product.id}`)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#11201B] text-xs font-medium"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Ajuster
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/catalogue/${product.id}/modifier`)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                        title="Modifier le produit"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/mouvements?product_id=${product.id}`)}
                    className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1D4ED8]"
                    title="Historique des mouvements"
                  >
                    <History className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Vue Ordinateur : tableau clair */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5">Produit</th>
                  <th className="text-left px-4 py-2.5">SKU</th>
                  <th className="text-right px-4 py-2.5">Prix de vente</th>
                  <th className="text-right px-4 py-2.5">Stock</th>
                  <th className="text-right px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-[#11201B]">
                      {product.name}
                      <span className="ml-2 text-xs text-slate-400">({product.unit})</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                      {product.sku}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {Number(product.sale_price).toLocaleString("fr-FR")} F
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          product.isLowStock ? "text-[#B42318]" : "text-[#00875A]"
                        }`}
                      >
                        {product.isLowStock && (
                          <span className="w-2 h-2 rounded-full bg-[#B42318]" />
                        )}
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
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-[#11201B]"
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
                          title="Historique"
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

          {products.length >= limit && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + 50)}
              className="w-full py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium text-sm hover:bg-slate-50"
            >
              Charger plus de produits
            </button>
          )}
        </>
      )}

      {/* Import / Export CSV avec libellé 100% en français */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
        {canManage && (
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-50 text-[#00875A] border border-emerald-200 text-sm font-medium cursor-pointer hover:bg-emerald-100 transition">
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
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#11201B] text-white text-sm font-medium hover:opacity-90 transition"
        >
          <Download className="w-4 h-4" strokeWidth={1.75} />
          Exporter le stock
        </button>
      </div>
    </div>
  );
}