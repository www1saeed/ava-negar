import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranscriberPage } from './features/transcriber/transcriber.page';

@Component({
  selector: 'app-root',
  imports: [TranscriberPage],
  template: '<app-transcriber />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
