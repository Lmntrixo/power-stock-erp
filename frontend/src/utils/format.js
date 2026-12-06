/**
 * Formate une quantité : retire les zéros inutiles.
 * 1.000 → "1", 0.500 → "0,5", 1.250 → "1,25", -3.000 → "-3"
 */
export function formatQty(qty) {
  const num = Number(qty);
  if (isNaN(num)) return "0";
  return num.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
}

/**
 * Formate un montant en XAF.
 */
export function formatXAF(amount) {
  return Number(amount || 0).toLocaleString("fr-FR") + " XAF";
}