/**
 * Blinking for every portrait on screen, from one shared timer: every so often one
 * visible face swaps to its closed-eye image for a moment. Nothing animates in between,
 * so a page full of portraits costs nothing while it sits still.
 */
const EACH_MS = 6000; // each face blinks about this often
const SHUT_MS = 140;

const faces = new Map<Element, { open: string; shut: string }>();
const visible = new Set<Element>();
let timer: ReturnType<typeof setTimeout> | null = null;
let io: IntersectionObserver | null = null;

function schedule(): void {
  if (timer !== null || !visible.size) return;
  timer = setTimeout(
    () => {
      timer = null;
      const all = [...visible];
      const el = all[Math.floor(Math.random() * all.length)] as HTMLElement | undefined;
      const f = el && faces.get(el);
      if (el && f && document.visibilityState === 'visible') {
        el.style.backgroundImage = f.shut;
        const shown = el.style.backgroundImage;
        setTimeout(() => {
          // Leave it alone if the portrait changed to someone else meanwhile.
          if (el.style.backgroundImage === shown) el.style.backgroundImage = f.open;
        }, SHUT_MS);
      }
      schedule();
    },
    Math.max(300, EACH_MS / visible.size) * (0.6 + Math.random() * 0.8),
  );
}

/** Register a portrait image; returns the cleanup. Does nothing for reduced motion. */
export function addBlinker(el: HTMLElement, open: string, shut: string): () => void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  new Image().src = shut; // decoded ahead of the first blink
  io ??= new IntersectionObserver((es) => {
    for (const e of es) {
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
    }
    schedule();
  });
  faces.set(el, { open: `url(${open})`, shut: `url(${shut})` });
  io.observe(el);
  return () => {
    faces.delete(el);
    visible.delete(el);
    io?.unobserve(el);
  };
}
