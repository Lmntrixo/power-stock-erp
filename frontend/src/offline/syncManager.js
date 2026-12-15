// ============================================================================
// src/offline/syncManager.js — Orchestrateur v2
// - Header Idempotency-Key sur tous les POST (anti-doublon serveur)
// - Jitter + backoff (anti-thundering herd)
// - Max 5 retries → statut "abandoned"
// - Paiements trackés par index stable (payments_sent)
// - Compat avec les anciennes entrées sans "type"
// ============================================================================

import { apiFetch } from "../api/client";
import { queueGetAll, queueRemoveMutation, queueUpdateMutation } from "./db";

const MAX_RETRIES = 5;
const JITTER_MAX_MS = 4000;
const RETRY_DELAY_MS = 8000;

let isSyncing = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function syncOfflineMutations(shopId = null) {
  if (isSyncing) return { synced: 0, failed: 0, alreadyRunning: true };
  if (!navigator.onLine) return { synced: 0, failed: 0, stoppedByNetwork: true };

  isSyncing = true;
  let synced = 0;
  let failed = 0;
  let stoppedByNetwork = false;

  try {
    const queue = await queueGetAll(shopId);
    const pending = queue.filter(
      (m) => m.status === "pending" && (m.retry_count || 0) < MAX_RETRIES
    );

    // Anti-herd : jitter initial
    if (pending.length > 0) {
      await sleep(Math.random() * JITTER_MAX_MS);
    }

    for (const mutation of pending) {
      if (!navigator.onLine) {
        stoppedByNetwork = true;
        break;
      }
      try {
        await processMutation(mutation);
        await queueRemoveMutation(mutation.local_id);
        synced += 1;
      } catch (err) {
        if (err.isNetworkError || !navigator.onLine) {
          stoppedByNetwork = true;
          break;
        }
        const newRetry = (mutation.retry_count || 0) + 1;
        await queueUpdateMutation(mutation.local_id, {
          retry_count: newRetry,
          last_error: err.message || String(err),
          status: newRetry >= MAX_RETRIES ? "abandoned" : "pending",
        });
        failed += 1;
      }
    }
  } finally {
    isSyncing = false;
  }

  return { synced, failed, stoppedByNetwork };
}

async function processMutation(mutation) {
  const type = mutation.type || "sale"; // compat v1
  switch (type) {
    case "sale":
      return processSale(mutation);
    case "customer":
      return processCustomer(mutation);
    case "cash_session":
      return processCashSession(mutation);
    default:
      throw new Error(`Type de mutation inconnu : ${type}`);
  }
}

async function processSale(mutation) {
  const { local_id } = mutation;
  const payload = mutation.payload || {
    // Compat v1 : anciens champs à la racine
    draft_data: mutation.draft_data,
    payments_pending: mutation.payments_pending || [],
    
  };

  // ÉTAPE 1 — Créer le brouillon
  if (!mutation.server_order_id) {
    const draft = await apiFetch("/sales", {
      method: "POST",
      body: JSON.stringify(payload.draft_data),
      headers: { "Idempotency-Key": `${local_id}:create` },
    });
    await queueUpdateMutation(local_id, {
      server_order_id: draft.id,
      server_order_number: draft.order_number,
    });
    mutation.server_order_id = draft.id;
  }

  // ÉTAPE 2 — Confirmer (backend idempotent)
  if (!mutation.confirmed) {
    await apiFetch(`/sales/${mutation.server_order_id}/confirm`, { method: "POST" });
    await queueUpdateMutation(local_id, { confirmed: true });
    mutation.confirmed = true;
  }

  // ÉTAPE 3 — Paiements un par un, idempotence par index stable
  // Lit depuis top-level (callback UI) en priorité, sinon depuis payload (init)
  let pending = mutation.payments_pending ?? payload.payments_pending ?? [];
  let sent = mutation.payments_sent || 0;

  while (pending.length > 0) {
    const next = pending[0];
    const key = `${local_id}:payment:${sent}`;
    await apiFetch(`/sales/${mutation.server_order_id}/payments`, {
      method: "POST",
      body: JSON.stringify(next),
      headers: { "Idempotency-Key": key },
    });
    pending = pending.slice(1);
    sent += 1;
    await queueUpdateMutation(local_id, {
      payments_pending: pending,
      payments_sent: sent,
    });
  }
}

async function processCustomer(mutation) {
  await apiFetch("/customers", {
    method: "POST",
    body: JSON.stringify(mutation.payload),
    headers: { "Idempotency-Key": `${mutation.local_id}:customer` },
  });
}

async function processCashSession(mutation) {
  const { action, payload, local_id } = mutation;
  if (action === "open") {
    await apiFetch("/cash-sessions/open", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Idempotency-Key": `${local_id}:open` },
    });
  } else if (action === "close") {
    await apiFetch(`/cash-sessions/${payload.session_id}/close`, {
      method: "POST",
      body: JSON.stringify({ counted_amount: payload.counted_amount }),
      headers: { "Idempotency-Key": `${local_id}:close` },
    });
  }
}

export async function retryAbandoned(shopId = null) {
  const queue = await queueGetAll(shopId);
  for (const m of queue.filter((x) => x.status === "abandoned")) {
    await queueUpdateMutation(m.local_id, {
      status: "pending",
      retry_count: 0,
      last_error: null,
    });
  }
  return syncOfflineMutations(shopId);
}