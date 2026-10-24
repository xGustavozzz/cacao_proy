import { TestBed } from '@angular/core/testing';

import { AvisosService } from './avisos.service';

describe('AvisosService', () => {
  let avisos: AvisosService;

  beforeEach(() => {
    avisos = TestBed.inject(AvisosService);
  });

  it('entrega el aviso de creación una sola vez', () => {
    avisos.marcarCreada('observacion-1');

    expect(avisos.consumirCreada('observacion-1')).toBe(true);
    expect(avisos.consumirCreada('observacion-1')).toBe(false);
  });

  it('no entrega el aviso a otra observación', () => {
    avisos.marcarCreada('observacion-1');

    expect(avisos.consumirCreada('observacion-2')).toBe(false);
    expect(avisos.consumirCreada('observacion-1')).toBe(true);
  });
});
