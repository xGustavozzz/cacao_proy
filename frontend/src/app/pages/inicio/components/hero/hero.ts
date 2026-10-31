import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScrollScene } from '../../animations/scroll-scene.directive';

@Component({
  selector: 'app-cacao-hero',
  imports: [RouterLink, ScrollScene],
  templateUrl: './hero.html',
  styleUrl: './hero.css',
})
export class CacaoHero {}
