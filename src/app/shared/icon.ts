import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import {
  BookCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  Copy,
  Download,
  FileAudio,
  GitCompareArrows,
  type IconNode,
  Info,
  Keyboard,
  Languages,
  PackageOpen,
  Pencil,
  Search,
  Settings,
  Share2,
  Trash2,
  Undo2,
  Volume2,
  X,
} from 'lucide';

/**
 * The app's icons: Lucide outlines (ISC), bundled with the app, so they work offline. Only the
 * icons listed here end up in the bundle.
 */
const ICONS = {
  copy: Copy,
  written: BookCheck,
  next: ChevronsLeft,
  share: Share2,
  file: FileAudio,
  clear: Trash2,
  info: Info,
  language: Languages,
  keyboard: Keyboard,
  compare: GitCompareArrows,
  models: PackageOpen,
  download: Download,
  settings: Settings,
  undo: Undo2,
  close: X,
  edit: Pencil,
  search: Search,
  back: ChevronLeft,
  forward: ChevronRight,
  listen: Volume2,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

/** Icons that point a direction and are mirrored in right-to-left text. */
const MIRRORED: ReadonlySet<IconName> = new Set(['undo', 'share', 'back', 'forward']);

const SVG = 'http://www.w3.org/2000/svg';

/** A decorative icon (`aria-hidden`); the button around it carries the name. */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  host: {
    class: 'inline-flex shrink-0',
    'aria-hidden': 'true',
    '[attr.data-mirrored]': 'mirrored() || null',
  },
})
export class Icon {
  readonly name = input.required<IconName>();
  /** Size in pixels. */
  readonly size = input(22);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  protected mirrored(): boolean {
    return MIRRORED.has(this.name());
  }

  constructor() {
    effect(() => {
      const svg = this.document.createElementNS(SVG, 'svg');
      const size = String(this.size());
      const attrs: Record<string, string> = {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        focusable: 'false',
      };
      for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
      for (const [tag, nodeAttrs] of ICONS[this.name()]) {
        const child = this.document.createElementNS(SVG, tag);
        for (const [k, v] of Object.entries(nodeAttrs)) child.setAttribute(k, String(v));
        svg.appendChild(child);
      }
      this.host.replaceChildren(svg);
    });
  }
}
