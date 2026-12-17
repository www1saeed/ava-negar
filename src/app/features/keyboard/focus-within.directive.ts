import { Directive, ElementRef, inject, output } from '@angular/core';

/**
 * Reports whether the focus is anywhere inside the host: moving it between children (from the
 * editor into the character bar, say) does not count as leaving.
 */
@Directive({
  selector: '[appFocusWithin]',
  host: {
    '(focusin)': 'appFocusWithin.emit(true)',
    '(focusout)': 'onFocusOut($event)',
  },
})
export class FocusWithin {
  readonly appFocusWithin = output<boolean>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (!next || !this.host.nativeElement.contains(next)) this.appFocusWithin.emit(false);
  }
}
