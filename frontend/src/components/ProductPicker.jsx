import { useState, useMemo, useRef, useEffect } from "react";

/**
 * Combobox de sélection de produit.
 * - Tape pour filtrer par nom ou SKU
 * - Clique sur une suggestion pour sélectionner
 * - Le bouton "×" efface la sélection
 */
export default function ProductPicker({ products, value, onChange, placeholder = "Rechercher un produit..." }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  // Le produit actuellement sélectionné (pour l'affichage)
  const selected = useMemo(
    () => products.find((p) => p.id === value),
    [products, value]
  );

  // Filtre les produits selon la recherche (nom ou SKU), limite à 20 résultats
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q)
        )
      : products;
    return base.slice(0, 20);
  }, [products, query]);

  // Ferme le dropdown si clic à l'extérieur
  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function selectProduct(product) {
    onChange(product.id);
    setQuery("");
    setOpen(false);
  }

  function clearSelection() {
    onChange("");
    setQuery("");
  }

  return (
    <div ref={containerRef} className="relative flex-1 min-w-[200px]">
      {/* Input principal (affiche la sélection ou permet la recherche) */}
      {selected ? (
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-sm">
          <span className="font-medium text-slate-900">
            {selected.sku} — {selected.name}
          </span>
          <button
            type="button"
            onClick={clearSelection}
            className="ml-2 text-slate-500 hover:text-red-600 font-bold"
            aria-label="Effacer la sélection"
          >
            ×
          </button>
        </div>
      ) : (
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      )}

      {/* Dropdown des suggestions */}
      {open && !selected && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-500">Aucun résultat</div>
          ) : (
            filtered.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectProduct(p)}
                className="w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-100 last:border-b-0"
              >
                <div className="text-sm font-medium text-slate-900">{p.name}</div>
                <div className="text-xs text-slate-500">
                  SKU : {p.sku} · {p.unit}
                </div>
              </button>
            ))
          )}
          {!query && products.length > 20 && (
            <div className="px-3 py-1.5 text-[10px] text-slate-400 text-center bg-slate-50">
              Tapez pour affiner ({products.length} produits au total)
            </div>
          )}
        </div>
      )}
    </div>
  );
}