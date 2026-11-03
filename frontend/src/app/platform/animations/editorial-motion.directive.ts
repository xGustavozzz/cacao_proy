import {
  afterNextRender,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  NgZone,
} from '@angular/core';

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** One-time entrances and reversible scroll scenes, with native scrolling. */
@Directive({ selector: '[appEditorialMotion]' })
export class EditorialMotion {
  readonly appEditorialMotion = input<'hero' | 'content' | 'access'>('content');
  private readonly root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.connect()));
  }

  private connect(): void {
    if (typeof window.matchMedia !== 'function') return;
    const root = this.root;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const compact = window.matchMedia('(max-width: 800px)');
    const entrances = Array.from(root.querySelectorAll<HTMLElement>('[data-enter]'));
    const seen = new Set<Element>();
    const track = root.querySelector<HTMLElement>('[data-guide-track]');
    const drifts = Array.from(root.querySelectorAll<HTMLElement>('[data-drift]'));
    let observer: IntersectionObserver | undefined;
    let frame = 0;
    let disposed = false;

    const show = (element: Element) => {
      seen.add(element);
      element.classList.remove('motion-pending');
      observer?.unobserve(element);
    };

    const update = () => {
      frame = 0;
      if (disposed) return;
      const quiet = reduced.matches || compact.matches;
      const rect = root.getBoundingClientRect();
      const progress = clamp(-rect.top / Math.max(1, rect.height));
      root.dataset['editorialMotion'] = reduced.matches ? 'off' : 'on';
      root.dataset['motionScope'] = this.appEditorialMotion();
      root.style.setProperty('--image-y', `${quiet ? 0 : progress * 78}px`);
      root.style.setProperty('--image-scale', String(quiet ? 1 : 1.12 - progress * 0.08));
      root.style.setProperty('--copy-y', `${quiet ? 0 : progress * -26}px`);
      root.style.setProperty('--photo-inset', `${quiet ? 0 : progress * 5}%`);
      for (const image of drifts) {
        const box = image.parentElement!.getBoundingClientRect();
        const through = clamp(
          (window.innerHeight - box.top) / Math.max(1, window.innerHeight + box.height),
        );
        image.style.setProperty('--drift-y', `${quiet ? 0 : (through - 0.5) * 70}px`);
      }
      if (track) {
        const box = track.getBoundingClientRect();
        const through = quiet
          ? 0
          : clamp((window.innerHeight * 0.48 - box.top) / Math.max(1, box.height));
        root.style.setProperty('--guide-progress', String(through));
        root.dataset['guideStep'] = String(Math.min(3, Math.floor(through * 4)));
        for (let index = 1; index <= 3; index++) {
          root.style.setProperty(
            `--guide-mask-${index}`,
            `${(1 - clamp((through * 4 - index) / 0.55)) * 100}%`,
          );
        }
      }
    };

    const schedule = () => {
      if (!disposed && !frame) frame = requestAnimationFrame(update);
    };

    const configure = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      observer?.disconnect();
      entrances.forEach((element) => element.classList.remove('motion-pending'));
      update();
      if (reduced.matches || typeof IntersectionObserver === 'undefined') return;
      try {
        observer = new IntersectionObserver(
          (entries) => {
            if (disposed) return;
            for (const entry of entries) if (entry.isIntersecting) show(entry.target);
          },
          { threshold: 0.1, rootMargin: '0px 0px -16px 0px' },
        );
        entrances.forEach((element, index) => {
          if (seen.has(element)) return;
          element.style.setProperty('--enter-delay', `${(index % 4) * 75}ms`);
          element.classList.add('motion-pending');
          observer!.observe(element);
        });
      } catch {
        observer?.disconnect();
        entrances.forEach((element) => element.classList.remove('motion-pending'));
      }
    };

    const revealFocus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      for (const element of entrances) if (element.contains(event.target)) show(element);
    };

    configure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    reduced.addEventListener('change', configure);
    compact.addEventListener('change', schedule);
    root.addEventListener('focusin', revealFocus);
    this.destroy.onDestroy(() => {
      disposed = true;
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      reduced.removeEventListener('change', configure);
      compact.removeEventListener('change', schedule);
      root.removeEventListener('focusin', revealFocus);
    });
  }
}
