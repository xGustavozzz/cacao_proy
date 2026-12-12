/**
 * La máquina de estados del dibujo, con un Leaflet falso.
 *
 * jsdom no tiene disposición ni tamaños, así que un Leaflet real no sabría
 * dónde cae un clic. Lo que se comprueba aquí no es el pintado sino las
 * decisiones: cuándo hay geometría guardable, qué gestos se bloquean, y que el
 * trazado sobreviva a lo que pueda salir mal.
 */

import type * as Leaflet from 'leaflet';
import { GeoPosition } from '../../geo/geo.models';
import type { LeafletModule } from '../../geo/leaflet.loader';
import { DrawController, EstadoDibujo } from './draw-controller';

type Manejador = (evento: unknown) => void;

/** Capa falsa que recuerda los manejadores para poder dispararlos. */
function capaFalsa() {
  const manejadores = new Map<string, Manejador[]>();
  return {
    manejadores,
    on(nombre: string, fn: Manejador) {
      manejadores.set(nombre, [...(manejadores.get(nombre) ?? []), fn]);
      return this;
    },
    disparar(nombre: string, evento: unknown) {
      for (const fn of manejadores.get(nombre) ?? []) fn(evento);
    },
    setLatLngs() {
      return this;
    },
    getLatLng() {
      return this.latlng;
    },
    latlng: { lat: 0, lng: 0 },
    addTo() {
      return this;
    },
    remove() {},
  };
}

function leafletFalso() {
  const marcadores: ReturnType<typeof capaFalsa>[] = [];
  const capasDelGrupo: unknown[] = [];
  const grupo = {
    addTo() {
      return grupo;
    },
    addLayer(capa: unknown) {
      capasDelGrupo.push(capa);
      return grupo;
    },
    clearLayers() {
      capasDelGrupo.length = 0;
      marcadores.length = 0;
      return grupo;
    },
    remove() {},
  };
  const L = {
    layerGroup: () => grupo,
    polyline: () => capaFalsa(),
    marker: (posicion: [number, number]) => {
      const marcador = capaFalsa();
      marcador.latlng = { lat: posicion[0], lng: posicion[1] };
      marcadores.push(marcador);
      return marcador;
    },
    divIcon: (opciones: unknown) => opciones,
    DomEvent: { stop: () => {} },
  } as unknown as LeafletModule;
  return { L, marcadores, capasDelGrupo };
}

function mapaFalso() {
  const manejadores = new Map<string, Manejador[]>();
  const contenedor = document.createElement('div');
  return {
    on(nombre: string, fn: Manejador) {
      manejadores.set(nombre, [...(manejadores.get(nombre) ?? []), fn]);
    },
    off() {},
    getContainer: () => contenedor,
    pulsar(lon: number, lat: number) {
      for (const fn of manejadores.get('click') ?? []) fn({ latlng: { lat, lng: lon } });
    },
  };
}

function montar() {
  const { L, marcadores } = leafletFalso();
  const mapa = mapaFalso();
  const estados: EstadoDibujo[] = [];
  const controlador = new DrawController(L, mapa as unknown as Leaflet.Map, (estado) =>
    estados.push(estado),
  );
  const ultimo = () => estados[estados.length - 1];
  return { controlador, mapa, marcadores, estados, ultimo };
}

const CUADRADO: GeoPosition[] = [
  [-79.46, -1.02],
  [-79.4591, -1.02],
  [-79.4591, -1.0191],
  [-79.46, -1.0191],
];

describe('Máquina de estados del dibujo', () => {
  it('empieza inactivo y no reacciona a los clics del mapa', () => {
    const { controlador, mapa, estados } = montar();
    expect(controlador.activo()).toBe(false);
    mapa.pulsar(-79.46, -1.02);
    expect(estados).toHaveLength(0);
    controlador.destruir();
  });

  it('pasa de trazando a editando al tercer vértice', () => {
    const { controlador, mapa, ultimo } = montar();
    controlador.iniciar();
    expect(ultimo().modo).toBe('trazando');
    mapa.pulsar(...(CUADRADO[0] as [number, number]));
    mapa.pulsar(...(CUADRADO[1] as [number, number]));
    expect(ultimo().modo).toBe('trazando');
    expect(ultimo().geometria).toBeNull();
    mapa.pulsar(...(CUADRADO[2] as [number, number]));
    expect(ultimo().modo).toBe('editando');
    expect(ultimo().geometria).not.toBeNull();
    controlador.destruir();
  });

  it('no llama problema a un trazado todavía incompleto', () => {
    // Un aviso rojo en el segundo toque haría sentir que se está haciendo mal
    // algo que simplemente no ha terminado.
    const { controlador, mapa, ultimo } = montar();
    controlador.iniciar();
    mapa.pulsar(...(CUADRADO[0] as [number, number]));
    mapa.pulsar(...(CUADRADO[1] as [number, number]));
    expect(ultimo().problema).toBeNull();
    expect(ultimo().areaHa).toBe(0);
    controlador.destruir();
  });

  it('informa del área en vivo desde el tercer vértice', () => {
    const { controlador, mapa, ultimo } = montar();
    controlador.iniciar();
    for (const [lon, lat] of CUADRADO) mapa.pulsar(lon, lat);
    expect(ultimo().areaHa).toBeGreaterThan(0.9);
    expect(ultimo().areaHa).toBeLessThan(1.1);
    expect(ultimo().vertices).toBe(4);
    controlador.destruir();
  });

  it('bloquea el guardado mientras el contorno se cruce', () => {
    const { controlador, mapa, ultimo } = montar();
    controlador.iniciar();
    // Corbatín: las diagonales del cuadrado.
    for (const i of [0, 2, 1, 3]) mapa.pulsar(...(CUADRADO[i] as [number, number]));
    expect(ultimo().geometria).toBeNull();
    expect(ultimo().problema).toContain('se cruza');
    controlador.destruir();
  });

  it('editar una geometría existente arranca ya en modo edición', () => {
    const { controlador, ultimo } = montar();
    controlador.iniciar({ type: 'Polygon', coordinates: [[...CUADRADO, CUADRADO[0]]] });
    expect(ultimo().modo).toBe('editando');
    expect(ultimo().vertices).toBe(4);
    expect(ultimo().geometria).not.toBeNull();
    controlador.destruir();
  });

  it('cancelar vacía el trazado y sale del modo', () => {
    const { controlador, mapa, ultimo } = montar();
    controlador.iniciar();
    for (const [lon, lat] of CUADRADO) mapa.pulsar(lon, lat);
    controlador.cancelar();
    expect(controlador.activo()).toBe(false);
    expect(ultimo().modo).toBe('inactivo');
    expect(ultimo().vertices).toBe(0);
    expect(controlador.verticesActuales()).toEqual([]);
    controlador.destruir();
  });

  it('Escape cancela, que es lo primero que intenta cualquiera', () => {
    const { controlador, mapa, ultimo } = montar();
    controlador.iniciar();
    for (const [lon, lat] of CUADRADO) mapa.pulsar(lon, lat);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(ultimo().modo).toBe('inactivo');
    controlador.destruir();
  });

  it('destruir suelta el listener de teclado', () => {
    const { controlador, mapa, estados } = montar();
    controlador.iniciar();
    mapa.pulsar(...(CUADRADO[0] as [number, number]));
    controlador.destruir();
    const antes = estados.length;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(estados).toHaveLength(antes);
  });

  it('recuperar devuelve intacto un trazado que no se llegó a guardar', () => {
    // Es la red tras un 409: el contorno de la persona no se pierde porque
    // otro administrador tocara la misma parcela mientras tanto.
    const { controlador, mapa, ultimo } = montar();
    controlador.iniciar();
    for (const [lon, lat] of CUADRADO) mapa.pulsar(lon, lat);
    const guardados = controlador.verticesActuales();
    controlador.cancelar();
    controlador.recuperar(guardados);
    expect(controlador.verticesActuales()).toEqual(CUADRADO);
    expect(ultimo().modo).toBe('editando');
    expect(ultimo().geometria).not.toBeNull();
    controlador.destruir();
  });

  it('verticesActuales entrega copias: nadie edita el trazado por detrás', () => {
    const { controlador, mapa } = montar();
    controlador.iniciar();
    for (const [lon, lat] of CUADRADO) mapa.pulsar(lon, lat);
    const copia = controlador.verticesActuales();
    copia[0][0] = -70;
    expect(controlador.verticesActuales()[0]).toEqual(CUADRADO[0]);
    controlador.destruir();
  });
});

describe('Gestos sobre los vértices', () => {
  /** Los marcadores de vértice son los primeros tantos como vértices haya. */
  function verticesDibujados(marcadores: ReturnType<typeof capaFalsa>[], cuantos: number) {
    return marcadores.slice(-cuantos);
  }

  it('no deja quitar un vértice si quedarían menos de tres', () => {
    // Dejar el trazado por debajo del mínimo lo volvería imposible de guardar
    // sin que nada explicara por qué; es mejor que el gesto no haga nada.
    const { controlador, mapa, marcadores, ultimo } = montar();
    controlador.iniciar();
    for (const i of [0, 1, 2]) mapa.pulsar(...(CUADRADO[i] as [number, number]));
    const vertices = verticesDibujados(marcadores, 3);
    vertices[0].disparar('dblclick', {});
    expect(ultimo().vertices).toBe(3);
    expect(controlador.verticesActuales()).toHaveLength(3);
    controlador.destruir();
  });

  it('quita el vértice cuando sobran', () => {
    const { controlador, mapa, marcadores } = montar();
    controlador.iniciar();
    for (const [lon, lat] of CUADRADO) mapa.pulsar(lon, lat);
    const antes = controlador.verticesActuales();
    // Tras pintar, los últimos cuatro marcadores son los vértices.
    verticesDibujados(marcadores, 4)[0].disparar('dblclick', {});
    const despues = controlador.verticesActuales();
    expect(despues.length).toBe(antes.length - 1);
    controlador.destruir();
  });
});
