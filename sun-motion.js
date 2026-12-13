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
    const menu = document.querySelector('.gui');
    const show = new IntersectionObserver(entries => {
      if (entries.some(entry=>entry.isIntersecting)) {
        show.disconnect();
        if (!reduceMotion.matches) animate(menu,{opacity:[.6,1],y:[14,0]},{duration:.45,ease:'easeOut'});
      }
    });
    show.observe(menu);
  }).catch(()=>{});
}
