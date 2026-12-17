import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CONTENT, LANGS, LINKS, PAGES, langPrefix, type Lang } from './content';

/** Header with navigation, the page, and a footer with the Negar link and the language switch. */
@Component({
  selector: 'site-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './layout.html',
})
export class Layout {
  readonly lang = input.required<Lang>();
  protected readonly t = computed(() => CONTENT[this.lang()]);
  protected readonly prefix = computed(() => langPrefix(this.lang()));
  protected readonly pages = PAGES;
  protected readonly links = LINKS;
  protected readonly languages = LANGS.map((code) => ({
    code,
    name: CONTENT[code].languageName,
    href: langPrefix(code),
  }));
}
