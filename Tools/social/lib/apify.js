const API_BASE = 'https://api.apify.com/v2';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatFetchError(err) {
  const cause = err?.cause;
  if (!cause) return err?.message || String(err);
  const parts = [cause.code, cause.message].filter(Boolean);
  return `${err.message} (${parts.join(': ')})`;
}

async function fetchWithRetry(url, options = {}, { retries = 4, delayMs = 2000, timeoutMs = 30000 } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if ((res.status >= 500 || res.status === 429) && attempt < retries) {
        console.warn(`  [apify] HTTP ${res.status}, повтор ${attempt}/${retries}...`);
        await sleep(delayMs * attempt);
        continue;
      }

      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        console.warn(`  [apify] Сбой сети: ${formatFetchError(err)} — повтор ${attempt}/${retries}...`);
        await sleep(delayMs * attempt);
      }
    }
  }
  throw new Error(formatFetchError(lastErr));
}

async function runActor(actorName, input, token, { pollMs = 5000, timeoutMs = 10 * 60 * 1000 } = {}) {
  const actorId = actorName.replace('/', '~');
  const startUrl = `${API_BASE}/acts/${encodeURIComponent(actorId)}/runs?token=${encodeURIComponent(token)}`;

  const startRes = await fetchWithRetry(
    startUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
    { retries: 3, delayMs: 2000, timeoutMs: 30000 }
  );

  if (!startRes.ok) {
    const body = await startRes.text();
    throw new Error(`Apify start failed (${startRes.status}): ${body}`);
  }

  const { data: run } = await startRes.json();
  const runId = run.id;
  const startedAt = Date.now();

  let status = run.status;
  let datasetId = run.defaultDatasetId;

  while (status === 'READY' || status === 'RUNNING') {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`Apify run ${runId} timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    await sleep(pollMs);

    const statusRes = await fetchWithRetry(
      `${API_BASE}/actor-runs/${runId}?token=${encodeURIComponent(token)}`,
      {},
      { retries: 5, delayMs: 3000, timeoutMs: 30000 }
    );
    if (!statusRes.ok) {
      throw new Error(`Apify status check failed (${statusRes.status})`);
    }
    const { data: updated } = await statusRes.json();
    status = updated.status;
    datasetId = updated.defaultDatasetId;
  }

  if (status !== 'SUCCEEDED') {
    throw new Error(`Apify run ${runId} finished with status: ${status}`);
  }

  const itemsRes = await fetchWithRetry(
    `${API_BASE}/datasets/${datasetId}/items?clean=true&format=json&token=${encodeURIComponent(token)}`,
    {},
    { retries: 4, delayMs: 2000, timeoutMs: 60000 }
  );
  if (!itemsRes.ok) {
    throw new Error(`Apify dataset fetch failed (${itemsRes.status})`);
  }

  const items = await itemsRes.json();
  return { runId, datasetId, items: Array.isArray(items) ? items : [] };
}

async function getUsageLimit(token) {
  const res = await fetchWithRetry(`${API_BASE}/users/me/limits`, {
    headers: { Authorization: `Bearer ${token}` },
  }, { retries: 2, delayMs: 1000, timeoutMs: 15000 });
  if (!res.ok) throw new Error(`Apify limits HTTP ${res.status}`);
  const { data } = await res.json();
  return summarizeUsage(data);
}

function summarizeUsage(data) {
  const limit = data?.limits?.maxMonthlyUsageUsd;
  const used = data?.current?.monthlyUsageUsd;
  if (!Number.isFinite(limit) || !Number.isFinite(used) || limit < 0 || used < 0) {
    throw new Error('Apify did not return valid usage figures');
  }
  return { limit, used, remaining: Math.max(0, limit - used), endAt: data.monthlyUsageCycle?.endAt };
}

module.exports = { runActor, getUsageLimit, summarizeUsage };
