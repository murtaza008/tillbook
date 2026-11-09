/**
 * The browser tab title for the current page: "Sales · Tillbook". React 19 moves a <title>
 * rendered anywhere into <head>, so pages just render this.
 */
export function PageTitle({ children }) {
  const text = Array.isArray(children) ? children.join('') : String(children ?? '');
  return <title>{text ? `${text} · Tillbook` : 'Tillbook'}</title>;
}
