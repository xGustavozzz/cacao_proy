import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScrollScene } from '../../animations/scroll-scene.directive';
import { STORY_SCENES } from '../../models/story-scene';

@Component({
  selector: 'app-cacao-story',
  imports: [RouterLink, ScrollScene],
  templateUrl: './story.html',
  styleUrl: './story.css',
})
export class CacaoStory {
  protected readonly scenes = STORY_SCENES;
}
