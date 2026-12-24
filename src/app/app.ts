import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Appearance } from './core/settings/appearance';
import { TranscriberPage } from './features/transcriber/transcriber.page';

@Component({
  selector: 'app-root',
  imports: [TranscriberPage],
  template: '<app-transcriber />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  // Created with the app, so that the theme is there before the first page shows.
  protected readonly appearance = inject(Appearance);
}
