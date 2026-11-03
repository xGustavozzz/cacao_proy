import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CacaoHero } from './components/hero/hero';
import { CacaoStory } from './components/story/story';
import { ScrollScene } from './animations/scroll-scene.directive';

/** Portada pública: identidad y recorrido de una observación de campo. */
@Component({
  selector: 'app-inicio',
  imports: [RouterLink, CacaoHero, CacaoStory, ScrollScene],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css',
})
export class Inicio {}
