export const METRICS_DATA = [
  { id: "auth-api", name: "Auth API", env: "production", status: "healthy", p95Ms: 42, errorRate: 0.02 },
  { id: "billing-worker", name: "Billing Worker", env: "production", status: "degraded", p95Ms: 318, errorRate: 1.4 },
  { id: "search-index", name: "Search Index", env: "staging", status: "healthy", p95Ms: 65, errorRate: 0.1 },
  { id: "webhook-relay", name: "Webhook Relay", env: "production", status: "down", p95Ms: 0, errorRate: 100 },
  { id: "media-cdn", name: "Media CDN", env: "staging", status: "healthy", p95Ms: 28, errorRate: 0.0 },
];

export function filterServices(items, { env = "all", status = "all", query = "" } = {}) {
  const q = String(query).trim().toLowerCase();
  return items.filter((item) => {
    if (env !== "all" && item.env !== env) return false;
    if (status !== "all" && item.status !== status) return false;
    if (q && !item.name.toLowerCase().includes(q) && !item.id.toLowerCase().includes(q)) return false;
    return true;
  });
}
