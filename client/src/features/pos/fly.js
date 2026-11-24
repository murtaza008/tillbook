/**
 * A "+1" that arcs from the tapped product to the cart total, so the cashier sees where the
 * item went. Only for pointer taps (scans and the keyboard are fast enough to need none),
 * outside React (no re-render), and off with reduced motion.
 */
export function flyToCart(event) {
  if (!event || event.detail === 0) return; // keyboard "click"
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const target = [...document.querySelectorAll('[data-cart-total]')].find(
    (el) => el.getBoundingClientRect().width > 0,
  );
  if (!target) return;

  const to = target.getBoundingClientRect();
  const x0 = event.clientX;
  const y0 = event.clientY;
  const dx = to.left + to.width / 2 - x0;
  const dy = to.top + to.height / 2 - y0;

  const dot = document.createElement('div');
  dot.textContent = '+1';
  dot.setAttribute('aria-hidden', 'true');
  dot.className =
    'pointer-events-none fixed z-[60] grid size-8 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent shadow-lift';
  dot.style.left = `${x0 - 16}px`;
  dot.style.top = `${y0 - 16}px`;
  document.body.append(dot);

  const flight = dot.animate(
    [
      { transform: 'translate(0, 0) scale(0.5)', opacity: 0 },
      {
        transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 90}px) scale(1)`,
        opacity: 1,
        offset: 0.4,
      },
      { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0.3 },
    ],
    { duration: 620, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
  );
  flight.onfinish = () => {
    dot.remove();
    target.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }],
      { duration: 280, easing: 'ease-out' },
    );
  };
}
