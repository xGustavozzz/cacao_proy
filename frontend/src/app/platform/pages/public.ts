import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
@Component({ selector: 'app-public', imports: [RouterLink], templateUrl: './public.html' })
export class PublicPage {
  readonly section = inject(ActivatedRoute).snapshot.data['section'] as string;
}
