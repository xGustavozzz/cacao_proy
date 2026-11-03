import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-public-hero',
  imports: [RouterLink],
  templateUrl: './public-hero.html',
  styleUrl: './public-hero.css',
})
export class PublicHero {
  readonly section = input.required<string>();
}
