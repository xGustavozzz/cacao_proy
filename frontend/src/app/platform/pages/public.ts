import { EditorialMotion } from '../animations/editorial-motion.directive';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PublicHero } from './public-hero';
@Component({
  selector: 'app-public',
  imports: [RouterLink, PublicHero, EditorialMotion],
  templateUrl: './public.html',
  styleUrl: './public.css',
})
export class PublicPage {
  readonly section = inject(ActivatedRoute).snapshot.data['section'] as string;
  readonly steps = [
    {
      title: 'Ubica y registra.',
      text: 'Ingresa con tu cuenta, elige una parcela asignada y fotografía una mazorca bien enfocada. Añade tus notas: cada observación conserva la fecha de registro y su autor.',
    },
    {
      title: 'Dale una identidad.',
      text: 'Abre un seguimiento desde la observación y registra los códigos físicos de planta y mazorca. Usa los mismos códigos en cada visita para volver a la misma unidad.',
    },
    {
      title: 'Suma la mirada técnica.',
      text: 'El técnico revisa la evidencia, registra su valoración y define el siguiente paso. Cuando hace falta otra visita, programa una fecha de seguimiento.',
    },
    {
      title: 'Continúa la historia.',
      text: 'Añade nuevas fotografías desde el caso y consulta sus revisiones. Cada cierre lleva un motivo documentado; cerrar un seguimiento no significa que una mazorca se haya curado.',
    },
  ];
}
