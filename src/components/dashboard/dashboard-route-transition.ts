/** Dispatched so the dashboard shell can show the route-transition overlay (blur + spinner). */
export const DASHBOARD_ROUTE_TRANSITION_START = "tamayuz:dashboard-route-transition-start";

export function startDashboardRouteTransition(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(DASHBOARD_ROUTE_TRANSITION_START));
}
