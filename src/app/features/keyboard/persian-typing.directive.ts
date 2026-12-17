import { Directive, input } from '@angular/core';
import { persianCharFor } from './persian-layout';
import { typeInto } from './text-editing';

/**
 * Lets a physical keyboard with any layout type Persian (ISIRI 9147) into the host field.
 * Shortcuts (Ctrl, Alt, Meta, also AltGr) and input-method composition pass through unchanged.
 */
@Directive({
  selector: 'textarea[appPersianTyping]',
  host: { '(keydown)': 'onKeydown($event)' },
})
export class PersianTyping {
  readonly appPersianTyping = input(false);

  protected onKeydown(event: KeyboardEvent) {
    if (!this.appPersianTyping() || event.isComposing) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const char = persianCharFor(event.code, event.shiftKey);
    if (char === null) return;
    event.preventDefault();
    typeInto(event.target as HTMLTextAreaElement, char);
  }
}
