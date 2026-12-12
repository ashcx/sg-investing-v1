export const ROUTES = ['what-if', 'compare', 'portfolio', 'about'];

export function currentRoute() {
  const name = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTES.includes(name) ? name : 'what-if';
}

export function go(route) {
  location.hash = route;
}

/** Call `render(route)` now and on every hash change. */
export function startRouter(render) {
  const run = () => render(currentRoute());
  addEventListener('hashchange', run);
  run();
}
