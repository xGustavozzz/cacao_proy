import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EditorialMotion } from './editorial-motion.directive';

@Component({
  imports: [EditorialMotion],
  template: `<section appEditorialMotion="hero">
    <div data-enter><a href="#next">Continuar</a></div>
    <figure><img data-motion-image alt="Cacao" /></figure>
    <div data-guide-track><p data-enter>Un paso legible</p></div>
  </section>`,
})
class MotionHost {}

describe('Movimiento editorial accesible', () => {
  let fixture: ComponentFixture<MotionHost>;
  let root: HTMLElement;
  let top: number;
  let trackTop: number;
  let reduced: boolean;
  let compact: boolean;
  let pending: FrameRequestCallback | undefined;
  let preferenceChange: () => void;
  let enter: (entries: { isIntersecting: boolean; target: Element }[]) => void;
  const disconnect = vi.fn();

  beforeEach(async () => {
    top = 0;
    trackTop = 0;
    reduced = false;
    compact = false;
    pending = undefined;
    disconnect.mockClear();
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query.includes('reduced-motion') ? reduced : compact;
      },
      addEventListener: (_: string, callback: () => void) => {
        if (query.includes('reduced-motion')) preferenceChange = callback;
      },
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      pending = callback;
      return 17;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof enter) {
          enter = callback;
        }
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = disconnect;
      },
    );
    await TestBed.configureTestingModule({ imports: [MotionHost] }).compileComponents();
    fixture = TestBed.createComponent(MotionHost);
    root = fixture.nativeElement.querySelector('section');
    vi.spyOn(root, 'getBoundingClientRect').mockImplementation(
      () => ({ top, height: 1000 }) as DOMRect,
    );
    vi.spyOn(root.querySelector('[data-guide-track]')!, 'getBoundingClientRect').mockImplementation(
      () => ({ top: trackTop, height: 1000 }) as DOMRect,
    );
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function scroll() {
    window.dispatchEvent(new Event('scroll'));
    const callback = pending;
    pending = undefined;
    callback?.(0);
  }

  it('desplaza el texto y revierte el zoom y las máscaras con el scroll', () => {
    const initialScale = parseFloat(root.style.getPropertyValue('--image-scale'));
    top = -700;
    trackTop = -1000;
    scroll();
    expect(parseFloat(root.style.getPropertyValue('--image-scale'))).toBeLessThan(initialScale);
    expect(parseFloat(root.style.getPropertyValue('--copy-y'))).toBeLessThan(0);
    expect(root.style.getPropertyValue('--image-y')).toBe('');
    expect(root.style.getPropertyValue('--photo-inset')).toBe('');
    expect(root.dataset['guideStep']).toBe('3');
    expect(root.style.getPropertyValue('--guide-mask-3')).toBe('0%');
    top = 0;
    trackTop = window.innerHeight;
    scroll();
    expect(parseFloat(root.style.getPropertyValue('--image-scale'))).toBe(initialScale);
    expect(parseFloat(root.style.getPropertyValue('--copy-y'))).toBe(0);
    expect(root.dataset['guideStep']).toBe('0');
    expect(root.style.getPropertyValue('--guide-mask-3')).toBe('100%');
  });

  it('revela una entrada una sola vez al aparecer', () => {
    const text = root.querySelector('[data-enter]')!;
    expect(text.classList.contains('motion-pending')).toBe(true);
    enter([{ isIntersecting: true, target: text }]);
    expect(text.classList.contains('motion-pending')).toBe(false);
    preferenceChange();
    expect(text.classList.contains('motion-pending')).toBe(false);
  });

  it('muestra inmediatamente el contenido al activar movimiento reducido', () => {
    top = -500;
    scroll();
    reduced = true;
    preferenceChange();
    expect(root.dataset['editorialMotion']).toBe('off');
    expect(root.querySelector('.motion-pending')).toBeNull();
    expect(root.style.getPropertyValue('--image-scale')).toBe('1');
    expect(root.style.getPropertyValue('--guide-progress')).toBe('0');
  });

  it('mantiene el encuadre quieto en móvil', () => {
    compact = true;
    top = -500;
    trackTop = -900;
    scroll();
    expect(root.style.getPropertyValue('--copy-y')).toBe('0px');
    expect(root.style.getPropertyValue('--image-scale')).toBe('1');
    expect(root.style.getPropertyValue('--guide-progress')).toBe('0');
  });

  it('revela un bloque pendiente cuando recibe foco por teclado', () => {
    const link = root.querySelector('a')!;
    link.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(link.parentElement!.classList.contains('motion-pending')).toBe(false);
  });

  it('deja todo visible si el navegador no dispone de observador', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    preferenceChange();
    expect(root.querySelector('.motion-pending')).toBeNull();
  });

  it('cancela el frame y libera eventos al salir de la página', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    window.dispatchEvent(new Event('scroll'));
    fixture.destroy();
    expect(disconnect).toHaveBeenCalled();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(17);
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
  });
});
