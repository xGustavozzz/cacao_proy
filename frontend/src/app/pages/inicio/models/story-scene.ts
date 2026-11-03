export interface StoryScene {
  number: string;
  label: string;
  title: string;
  description: string;
  detail: string;
}

export const STORY_SCENES: readonly StoryScene[] = [
  {
    number: '01',
    label: 'OBSERVAR',
    title: 'Detente en los detalles.',
    description:
      'Una fotografía conserva lo que una mirada puede pasar por alto. Documenta el aspecto de la mazorca y los cambios que quieras seguir.',
    detail: 'La imagen es el punto de partida.',
  },
  {
    number: '02',
    label: 'REGISTRAR',
    title: 'Dale contexto a cada imagen.',
    description:
      'Elige la parcela, añade tus notas y guarda la fotografía. La fecha y los datos de la imagen acompañan cada observación.',
    detail: 'Fotografía + parcela + notas.',
  },
  {
    number: '03',
    label: 'CONSULTAR',
    title: 'Vuelve a la historia del cultivo.',
    description:
      'Recupera tus observaciones por parcela y fecha. Abre cada registro para consultar sus notas y volver a ver la fotografía original.',
    detail: 'Un historial que puedes recorrer.',
  },
];
