document.addEventListener('DOMContentLoaded', () => {
  const revealEls = document.querySelectorAll('.reveal');
  if (!revealEls.length) return;

  // Reveal as soon as any part of an element is 12% above the bottom of the
  // viewport. Using an intersection ratio instead would never fire for
  // elements much taller than the screen (e.g. the experience timeline).
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0, rootMargin: '0px 0px -12% 0px' }
  );

  revealEls.forEach((el) => observer.observe(el));
});
