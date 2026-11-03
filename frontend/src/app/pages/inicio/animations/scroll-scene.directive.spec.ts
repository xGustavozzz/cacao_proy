import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollScene } from './scroll-scene.directive';

@Component({
  imports: [ScrollScene],
  template:
    '<section appScrollScene="sequence"><div class="story-grid"><p data-reveal>Contenido accesible</p></div></section>',
})
class SceneHost {}

describe('ScrollScene', () => {
  let fixture: ComponentFixture<SceneHost>;
  let root: HTMLElement;
  let top = 0;
  let reduced = false;
  let pendingFrame: FrameRequestCallback | undefined;
  let preferenceChange: (() => void) | undefined;
  const disconnect = vi.fn();
  const cancelFrame = vi.fn();

  beforeEach(async () => {
    top = 0;
    reduced = false;
    pendingFrame = undefined;
    preferenceChange = undefined;
    disconnect.mockClear();
    cancelFrame.mockClear();
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query.includes('reduced-motion') && reduced;
      },
      addEventListener: (_event: string, callback: () => void) => {
        if (query.includes('reduced-motion')) preferenceChange = callback;
      },
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      pendingFrame = callback;
      return 7;
    });
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = disconnect;
      },
    );
    await TestBed.configureTestingModule({ imports: [SceneHost] }).compileComponents();
    fixture = TestBed.createComponent(SceneHost);
    root = fixture.nativeElement.querySelector('section');
    const grid = root.querySelector('.story-grid')!;
    vi.spyOn(grid, 'getBoundingClientRect').mockImplementation(
      () => ({ top, height: window.innerHeight + 900 }) as DOMRect,
    );
    fixture.detectChanges();
    await fixture.whenStable();
    flushFrame();
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function flushFrame(): void {
    const callback = pendingFrame;
    pendingFrame = undefined;
    callback?.(0);
  }

  it('avanza y retrocede las máscaras con el scroll sin ocultar el texto', () => {
    top = -900;
    window.dispatchEvent(new Event('scroll'));
    flushFrame();
    expect(root.style.getPropertyValue('--mask-three')).toBe('0%');
    expect(root.dataset['scene']).toBe('2');
    top = 0;
    window.dispatchEvent(new Event('scroll'));
    flushFrame();
    expect(root.style.getPropertyValue('--mask-three')).toBe('100%');
    expect(root.dataset['scene']).toBe('0');
    expect(root.textContent).toContain('Contenido accesible');
  });

  it('muestra las entradas inmediatamente al activar movimiento reducido', () => {
    expect(root.querySelector('[data-reveal]')?.classList.contains('reveal-wait')).toBe(true);
    reduced = true;
    preferenceChange?.();
    flushFrame();
    expect(root.dataset['motion']).toBe('off');
    expect(root.querySelector('.reveal-wait')).toBeNull();
    expect(root.style.getPropertyValue('--travel')).toBe('0px');
  });

  it('libera observadores, listeners y el frame pendiente al salir de la página', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    window.dispatchEvent(new Event('scroll'));
    fixture.destroy();
    expect(disconnect).toHaveBeenCalled();
    expect(cancelFrame).toHaveBeenCalledWith(7);
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
  });
});
