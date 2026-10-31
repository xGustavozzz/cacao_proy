import {
  afterNextRender,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  NgZone,
} from '@angular/core';

/** Scroll progress is reversible; entrance reveals run once. No scroll hijacking. */
@Directive({ selector: '[appScrollScene]' })
export class ScrollScene {
  readonly appScrollScene = input<'hero' | 'sequence' | 'reveal'>('reveal');
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.connect()));
  }

  private connect(): void {
    const root = this.element;
    if (typeof window.matchMedia !== 'function') return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const compact = window.matchMedia('(max-width: 760px)');
    let frame = 0;
    let observer: IntersectionObserver | undefined;
    const reveals = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    const update = () => {
      frame = 0;
      const target =
        this.appScrollScene() === 'sequence' ? (root.querySelector('.story-grid') ?? root) : root;
      const rect = target.getBoundingClientRect();
      const height = window.innerHeight;
      const reduced = preference.matches;
      root.dataset['motion'] = reduced ? 'off' : 'on';
      const progress = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height - height)));
      root.dataset['scene'] = String(Math.min(2, Math.floor(progress * 3)));
      const hero = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height)));
      root.style.setProperty('--travel', `${reduced || compact.matches ? 0 : hero * 110}px`);
      root.style.setProperty(
        '--scale',
        String(reduced || compact.matches ? 1 : 1.07 - hero * 0.07),
      );
      root.style.setProperty('--progress', String(progress));
      const reveal = (start: number) => Math.max(0, Math.min(1, (progress - start) / 0.18));
      root.style.setProperty('--mask-two', `${(1 - reveal(0.23)) * 100}%`);
      root.style.setProperty('--mask-three', `${(1 - reveal(0.65)) * 100}%`);
      root.style.setProperty('--record-lift', `${(1 - reveal(0.65)) * 35}px`);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const entrances = () => {
      observer?.disconnect();
      reveals.forEach((node) => node.classList.remove('reveal-wait'));
      if (!preference.matches && typeof IntersectionObserver !== 'undefined') {
        observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                entry.target.classList.remove('reveal-wait');
                observer?.unobserve(entry.target);
              }
            }
          },
          { threshold: 0.12 },
        );
        for (const node of reveals) {
          node.classList.add('reveal-wait');
          observer.observe(node);
        }
      }
      schedule();
    };
    update();
    entrances();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    preference.addEventListener('change', entrances);
    compact.addEventListener('change', schedule);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      preference.removeEventListener('change', entrances);
      compact.removeEventListener('change', schedule);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    });
  }
}
