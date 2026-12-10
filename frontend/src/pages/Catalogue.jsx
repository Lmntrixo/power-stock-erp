import { useEffect, useState,useDeferredValue } from "react";
import { useNavigate } from "react-router-dom";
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
  const [limit, setLimit] = useState(50);   // ← AJOUTER (50 produits par page)
  const [selectedCategory, setSelectedCategory] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  const canManage = user?.role === "owner" || user?.role === "manager";
  const loading = Boolean(activeShopId) && fetchedShopId !== activeShopId;
  // CORRIGE : affiche aussi les erreurs globales de loadBase (shopId === null)
  const activeError =
    error && (error.shopId === null || error.shopId === activeShopId)
      ? error.message
      : "";

 /* // Recharge produits + catégories + stock dès que l'utilisateur change de boutique
  useEffect(() => {
    if (!activeShopId) return;

    let cancelled = false;

    async function loadCatalogue() {
      try {
        const [productsData, categoriesData, stockData] = await Promise.all([
          apiFetch("/products"),
          apiFetch("/categories"),
          apiFetch(`/stock?shop_id=${activeShopId}`),
        ]);

        if (!cancelled) {
          setProducts(productsData);
          setCategories(categoriesData);
          setStockList(stockData);
          setError(null);
          setFetchedShopId(activeShopId);
        }
      } catch (err) {
        if (!cancelled) {
          setError({
            shopId: activeShopId,
            message: err.message || "Impossible de charger le catalogue",
          });
          setFetchedShopId(activeShopId);
        }
      }
    }

    loadCatalogue();
    return () => {
      cancelled = true;
    };
  }, [activeShopId]);*/
      // === useEffect 1 : Produits + catégories (UNE SEULE FOIS au mount) ===
  useEffect(() => {
    let cancelled = false;

    async function loadBase() {
      try {
        const [productsData, categoriesData] = await Promise.all([
          apiFetch(`/products?limit=${limit}`), // ← passe le limit à l'API
          apiFetch("/categories"),
        ]);

        if (!cancelled) {
          setProducts(productsData);
          setCategories(categoriesData);
        }
      } catch (err) {
        if (!cancelled) {
          setError({
            shopId: null,   // ← pas lié à une shop
            message: err.message || "Impossible de charger le catalogue",
          });
        }
      }
    }

    loadBase();
    return () => {
      cancelled = true;
    };
  }, [limit]);   // ← [] = une seule fois

  // === useEffect 2 : Stock (à CHAQUE changement de shop) ===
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
  }, [activeShopId]);   // ← [activeShopId] = à chaque changement

  // On range le stock dans un dictionnaire par product_id pour le retrouver facilement
  const stockByProductId = {};
  for (const line of stockList) {
    stockByProductId[line.product_id] = line;
  }

  // On associe chaque produit à son stock, puis on applique les 3 filtres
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
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
        Aucune boutique sélectionnée. Créez ou assignez une boutique pour voir le stock.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      

              {/* Barre de recherche + Filtres (style Lovable) */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
        {/* Input de recherche */}
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="search"
            placeholder="Nom / SKU"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Boutons d'action */}
        <div className="flex items-center gap-2">
          {/* Bouton Scan (visuel pour l'instant) */}
          <button
            type="button"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm14 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
            </svg>
            Scan
          </button>

          {/* Select Catégorie */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filtrer par catégorie"
            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">Toutes catégories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          {/* Bouton Stock bas */}
          <button
            type="button"
            onClick={() => setOnlyLowStock(!onlyLowStock)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition ${
              onlyLowStock
                ? "bg-red-50 border-red-300 text-red-700"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>⚠️</span> Stock bas
          </button>
        </div>
      </div>
      

      {/* Erreur éventuelle */}
      {activeError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {activeError}
        </div>
      )}

      {/* Liste des produits */}
      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">
          Chargement du catalogue...
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
          Aucun produit trouvé.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProducts.map((product) => (
            <div
              key={product.id}
              className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900 text-sm">
                    {product.name}
                  </h2>
                  <p className="text-xs text-slate-500">SKU : {product.sku}</p>
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                  {product.unit}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-slate-900">
                  {Number(product.sale_price).toLocaleString("fr-FR")} XAF
                </span>

                <span
                  className={`font-semibold flex items-center gap-1.5 ${
                    product.isLowStock ? "text-red-600" : "text-emerald-700"
                  }`}
                >
                  {product.isLowStock && (
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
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
        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
      >
        ✏️
      </button>
    </>
  )}
  {/* Historique accessible à TOUS les rôles */}
  <button
    type="button"
    onClick={() => navigate(`/mouvements?product_id=${product.id}`)}
    className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-medium"
  >
    📜
  </button>
</div>
            </div>
          ))}
          {/* CORRIGE : teste products.length >= limit pour ne pas cacher le bouton quand un filtre est actif */}
              {products.length >= limit && (
                <button
                  type="button"
                  onClick={() => setLimit((l) => l + 50)}
                  className="w-full py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium text-sm hover:bg-slate-50"
                >
                  Charger plus de produits ({products.length} charges {limit} limite)
                </button>
              )}
        </div>
        
      )}

      {/* Bouton Nouveau produit (owner / manager uniquement) */}
      {canManage && (
        <button
          type="button"
          onClick={() => navigate("/catalogue/nouveau")}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm"
        >
          + Nouveau produit
        </button>
      )}
      <div className="flex gap-2 mb-4">
  <input 
    type="file" 
    accept=".csv"
    onChange={async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      const formData = new FormData();
      formData.append("file", file);
      
      try {
        const res = await apiFetch("/products/import/csv", {
          method: "POST",
          body: formData,
          // Ne pas mettre de Content-Type manuel, le navigateur le fera pour FormData
        });
        alert(res.message);
        window.location.reload(); // Recharge pour voir les nouveaux produits
      } catch (err) {
        alert(err.message);
      }
    }}
    className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
  />
  <button
  onClick={async () => {
    // CORRIGE : fetch direct avec res.text() car apiFetch attend du JSON par défaut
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
      a.download = `stock_${activeShopId.slice(0,8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    }
  }}
  className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-medium"
>
  📤 Exporter le stock
</button>
</div>
    </div>
  );
}