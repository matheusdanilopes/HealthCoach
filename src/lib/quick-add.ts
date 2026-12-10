// Quick add from the Nina menu in the bottom bar. On the dashboard the bar
// fires this window event; from other pages it opens /dashboard?add=<kind>.

export type QuickAddKind = 'meal' | 'workout';

export const QUICK_ADD_EVENT = 'hc:quick-add';

export function parseQuickAdd(value: unknown): QuickAddKind | null {
  return value === 'meal' || value === 'workout' ? value : null;
}
