import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Armazón de la aplicación: identidad, navegación principal y contenido.
 *
 * Las páginas se cargan en el `router-outlet`; cada una define su propio
 * `h1`, por lo que el armazón no repite encabezados de nivel 1.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
