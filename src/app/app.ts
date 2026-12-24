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
  // Created with the app: it keeps the theme and the text size on the page.
  protected readonly appearance = inject(Appearance);
}
