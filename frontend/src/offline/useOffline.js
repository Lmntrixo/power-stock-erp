import { useCallback, useEffect, useState } from "react";
import { syncOfflineMutations } from "./syncManager";
import { getPendingCount, checkStorageQuota } from "./db";

export function useOffline(shopId) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [quotaWarning, setQuotaWarning] = useState(false);

  const sync = useCallback(async () => {
    if (!navigator.onLine) return null;
    setSyncing(true);
    try {
      const result = await syncOfflineMutations(shopId);
      setLastSyncAt(new Date());
      return result;
    } finally {
      setSyncing(false);
    }
  }, [shopId]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      // Jitter pour ne pas marteler le serveur au retour du réseau
      setTimeout(() => sync(), Math.random() * 5000);
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if (navigator.onLine) sync();
    const interval = setInterval(() => {
      if (navigator.onLine) sync();
    }, 60000);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(interval);
    };
  }, [sync]);

  useEffect(() => {
    const refresh = async () => {
      try {
        setPendingCount(await getPendingCount(shopId));
      } catch {
        setPendingCount(0);
      }
    };
    refresh();
    window.addEventListener("offline:queue-updated", refresh);
    return () => window.removeEventListener("offline:queue-updated", refresh);
  }, [shopId]);

  useEffect(() => {
    if (pendingCount > 50) {
      checkStorageQuota().then((q) => setQuotaWarning(!!q && q.percent > 80));
    }
  }, [pendingCount]);

  return { isOnline, pendingCount, syncing, lastSyncAt, quotaWarning, sync };
}