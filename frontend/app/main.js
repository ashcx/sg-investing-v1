import { catalog, DataLoadError, loadCatalog } from './data.js';
import { clear, h } from './dom.js';
import { describeLoadError } from './messages.js';
import { longDate } from './format.js';
import { startRouter } from './router.js';
import { initInputs } from './state.js';
import { loading, problem } from './ui.js';
import * as about from './views/about.js';
import * as compare from './views/compare.js';
import * as portfolio from './views/portfolio.js';
import * as whatIf from './views/what-if.js';

const VIEWS = { 'what-if': whatIf, compare, portfolio, about };
const main = document.getElementById('main');
let dispose = null;
let firstRender = true;

function highlightNav(route) {
  document.querySelectorAll('[data-route]').forEach((link) => {
    if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function render(route) {
  dispose?.();
  dispose = null;
  highlightNav(route);
  const view = VIEWS[route];
  document.title = `${view.title} · SG / Invest`;
  clear(main);
  const container = h('div', { class: 'view', 'data-view': route });
  main.append(container);
  dispose = view.mount(container) ?? null;
  if (!firstRender) main.focus({ preventScroll: true });
  firstRender = false;
  window.scrollTo(0, 0);
}

function showFailure(error) {
  if (!(error instanceof DataLoadError)) console.error(error);
  const parts = error instanceof DataLoadError
    ? describeLoadError(error)
    : { title: 'Something went wrong', text: 'Please try again.' };
  clear(main).append(problem({ ...parts, actionLabel: 'Retry', onAction: boot }));
}

async function boot() {
  main.setAttribute('aria-busy', 'true');
  clear(main).append(loading('Loading prices…'));
  try {
    await loadCatalog();
  } catch (error) {
    main.removeAttribute('aria-busy');
    showFailure(error);
    return;
  }
  main.removeAttribute('aria-busy');
  const generated = catalog.status.generated_at.slice(0, 10);
  const sameYear = catalog.status.last_price_date.slice(0, 4) === generated.slice(0, 4);
  const shortDate = (iso) => (sameYear ? longDate(iso).replace(/ \d{4}$/, '') : longDate(iso));
  document.getElementById('freshness').textContent =
    `Prices to ${shortDate(catalog.status.last_price_date)} · updated ${shortDate(generated)}`;
  initInputs(catalog);
  startRouter(render);
}

addEventListener('error', (event) => console.error(event.error ?? event.message));
boot().catch(showFailure);
