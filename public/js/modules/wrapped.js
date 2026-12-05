const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

const countUp = (element) => {
  const target = Number(element.dataset.countTo);
  if (!Number.isFinite(target) || target <= 0) {
    return;
  }

  const duration = Math.min(1600, 600 + target * 4);
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - (1 - progress) ** 3;
    element.textContent = Math.round(target * eased).toLocaleString("en-GB");
    if (progress < 1) {
      requestAnimationFrame(step);
    }
  };
  element.textContent = "0";
  requestAnimationFrame(step);
};

// Content is fully visible server-side; this only adds reveal and count-up motion on top.
export const initializeWrapped = () => {
  const root = document.querySelector("[data-wrapped]");
  if (!root || prefersReducedMotion() || !("IntersectionObserver" in window)) {
    return;
  }

  root.classList.add("wrapped-animate");
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          continue;
        }
        entry.target.classList.add("is-revealed");
        entry.target.querySelectorAll("[data-count-to]").forEach((counter) => {
          if (!counter.dataset.counted) {
            counter.dataset.counted = "true";
            countUp(counter);
          }
        });
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0, rootMargin: "0px 0px -10% 0px" },
  );

  root.querySelectorAll("[data-reveal]").forEach((element) => observer.observe(element));
};
