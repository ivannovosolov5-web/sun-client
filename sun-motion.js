const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
if (!reduceMotion.matches) {
  // Each library animates different elements, so their transforms cannot compete.
  import('https://cdn.jsdelivr.net/npm/animejs@4.0.2/+esm').then(({ animate, stagger }) => {
    if (reduceMotion.matches) return;
    animate('.hero-copy > *', { opacity: [0, 1], translateY: [16, 0], delay: stagger(95), duration: 680, ease: 'outCubic' });
    const cards = document.querySelectorAll('.feats article');
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) {
        observer.unobserve(entry.target);
        if (!reduceMotion.matches) animate(entry.target, { opacity: [0.35, 1], translateY: [14, 0], duration: 480, ease: 'outCubic' });
      }
    }, { threshold: 0.25 });
    cards.forEach(card => observer.observe(card));
  }).catch(() => {});
  import('https://cdn.jsdelivr.net/npm/motion@11.11.13/+esm').then(({ animate }) => {
    if (reduceMotion.matches) return;
    const sun = animate('.sun-disc', { scale: [1, 1.035, 1], opacity: [0.9, 1, 0.9] }, { duration: 5, repeat: Infinity, ease: 'easeInOut' });
    // Particle Line, adapted from Bklit UI's chart motif for the static page.
    const path = document.querySelector('#solar-particle-path');
    const points = [...document.querySelectorAll('.solar-particle')];
    const length = path.getTotalLength();
    const particles = animate(0, 1, { duration: 6, repeat: Infinity, ease: 'linear', onUpdate(value) {
      points.forEach((point, index) => {
        const position = path.getPointAtLength(((value + index / points.length) % 1) * length);
        point.setAttribute('cx', position.x);
        point.setAttribute('cy', position.y);
      });
    } });
    const update = () => {
      if (reduceMotion.matches || document.hidden || document.querySelector('[data-view="home"]').hidden) {
        sun.pause();
        particles.pause();
      } else {
        sun.play();
        particles.play();
      }
    };
    document.addEventListener('visibilitychange', update);
    window.addEventListener('hashchange', update);
    reduceMotion.addEventListener('change', update);
    update();
  }).catch(() => {});
}
