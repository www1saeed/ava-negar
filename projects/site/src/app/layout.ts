import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import {
  LANGS,
  LANGUAGE_NAMES,
  LINKS,
  NAV_PAGES,
  langPrefix,
  pageOf,
  type Lang,
  type SiteContent,
} from './content/types';

/** Header with navigation, the page, and a footer with the Negar link and the language switch. */
@Component({
  selector: 'site-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './layout.html',
})
export class Layout {
  readonly lang = input.required<Lang>();
  readonly content = input.required<SiteContent>();
  protected readonly prefix = computed(() => langPrefix(this.lang()));
  protected readonly pages = NAV_PAGES;
  protected readonly links = LINKS;
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  /** The page shown now, so the language switch and the skip link stay on it. */
  protected readonly page = computed(() => pageOf(this.url()));
  protected readonly here = computed(() => this.prefix() + this.page());
  protected readonly languages = computed(() =>
    LANGS.map((code) => ({
      code,
      name: LANGUAGE_NAMES[code],
      href: langPrefix(code) + this.page(),
    })),
  );

  /**
   * With <base href="/"> a bare "#main" would point at the home page, so the link carries the
   * current path; JavaScript then moves the focus without navigating.
   */
  protected skipToContent(event: Event) {
    event.preventDefault();
    const main = this.document.getElementById('main');
    main?.focus(); // focusing also scrolls it into view
  }
}
