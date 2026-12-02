const PROBE_URLS = ['/service-worker.js', '/'];
const PROBE_TIMEOUT_MS = 6000;
const PROBE_DEDUPE_WINDOW_MS = 1500;

let inflightProbe: Promise<boolean> | null = null;
let lastProbeAt = 0;
let lastProbeResult = true;

async function runProbe(): Promise<boolean> {
  for (const probeUrl of PROBE_URLS) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      const response = await fetch(`${probeUrl}?net=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (response.ok) return true;
    } catch {
      // Continue to next probe URL
      continue;
    }
  }

  // If all probes fail, fall back to navigator.onLine
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export async function checkNetworkOnline(options?: { force?: boolean }): Promise<boolean> {
  // First check navigator.onLine as a quick baseline
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  if (!options?.force && Date.now() - lastProbeAt < PROBE_DEDUPE_WINDOW_MS) {
    return lastProbeResult;
  }

  if (inflightProbe) {
    return inflightProbe;
  }

  inflightProbe = runProbe()
    .then((result) => {
      lastProbeAt = Date.now();
      lastProbeResult = result;
      return result;
    })
    .finally(() => {
      inflightProbe = null;
    });

  return inflightProbe;
}
