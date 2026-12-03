// Small dialogs for projects and rooms (feedback from the second hands-on test, issue #45):
// a new project and a new room ask for a name right away, with suggestions to tap; a room
// asks for its rough size first, so the size is not skipped unseen behind a phone keyboard.
// The description only shows when editing. Enter goes to the next field; in the last one it
// confirms. A "⋯" menu per list entry offers edit, add and delete (issue #46).

import { roughSize, type RoughSize } from './model';

export interface NameDialog {
  title: string;
  /** One quiet sentence below the title. */
  text?: string;
  label: string;
  /** Shown greyed in the empty field; taken when the field stays empty. */
  placeholder: string;
  value?: string;
  /** Names to tap. */
  chips?: string[];
  ok: string;
  cancel: string;
  /** With a description field (only when editing). */
  note?: { label: string; optional: string; value: string; placeholder: string };
  /** With the rough size before the name (rooms). */
  size?: { label: string; optional: string; hint: string; length: string; width: string; unit: string; next: string; value?: RoughSize };
  /** A delete button on the left (only when editing). */
  remove?: string;
}

export type NameResult = { name: string; note: string; size: RoughSize | null } | 'remove' | null;

const parse = (text: string): number | null => {
  const n = Number.parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : null;
};
const show = (n: number | null | undefined, decimal: string) => (n ? String(n).replace('.', decimal) : '');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const e: HTMLElementTagNameMap[K] = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids.filter((k): k is Node | string => k !== null));
  return e;
}

/** A sign only for the eye. */
function hidden(text: string) {
  const s = el('span', {}, text);
  s.setAttribute('aria-hidden', 'true');
  return s;
}

let seq = 0;
/** Opens the dialog; resolves with what was entered, 'remove', or null when cancelled. */
export function askName(o: NameDialog, decimal = ','): Promise<NameResult> {
  const id = `nd${++seq}`;
  const dialog = el('dialog', { className: 'name-dialog' });
  dialog.setAttribute('aria-labelledby', `${id}-title`);
  const name = el('input', { id: `${id}-name`, autocomplete: 'off', placeholder: o.placeholder, value: o.value ?? '' });
  const fields: HTMLInputElement[] = [];
  let sizeBlock: HTMLElement | null = null;
  let a: HTMLInputElement | null = null;
  let b: HTMLInputElement | null = null;
  if (o.size) {
    a = el('input', { id: `${id}-a`, inputMode: 'decimal', autocomplete: 'off', placeholder: o.size.length, value: show(o.size.value?.a, decimal) });
    b = el('input', { id: `${id}-b`, inputMode: 'decimal', autocomplete: 'off', placeholder: o.size.width, value: show(o.size.value?.b, decimal) });
    a.setAttribute('aria-label', o.size.length);
    b.setAttribute('aria-label', o.size.width);
    a.setAttribute('aria-describedby', `${id}-size-hint`);
    // The iPhone number pad has no Enter key: on touch screens a "Next" button stands in for it.
    const nextButton = el('button', { type: 'button', className: 'name-dialog__next' }, o.size.next);
    sizeBlock = el(
      'div',
      { className: 'name-dialog__size' },
      el('label', { htmlFor: a.id }, o.size.label, ' ', el('span', { className: 'optional' }, o.size.optional)),
      el('div', { className: 'name-dialog__row' }, a, hidden('×'), b, el('span', {}, o.size.unit), nextButton),
      el('p', { id: `${id}-size-hint`, className: 'hint' }, o.size.hint),
    );
    fields.push(a, b);
    const sizeA = a;
    const sizeB = b;
    let last: HTMLInputElement = sizeA;
    sizeA.addEventListener('focus', () => (last = sizeA));
    sizeB.addEventListener('focus', () => (last = sizeB));
    const hold = (e: Event) => {
      if (document.activeElement === sizeA || document.activeElement === sizeB) e.preventDefault();
    };
    nextButton.addEventListener('pointerdown', hold);
    nextButton.addEventListener('mousedown', hold);
    nextButton.addEventListener('click', () => {
      const next = last === sizeA ? sizeB : name;
      next.focus();
      next.scrollIntoView({ block: 'center' });
    });
  }
  fields.push(name);
  const chips = o.chips?.length
    ? el(
        'div',
        { className: 'chips' },
        ...o.chips.map((c) => {
          const chip = el('button', { type: 'button', className: 'chip' }, c);
          chip.addEventListener('click', () => {
            name.value = c;
            name.focus();
          });
          return chip;
        }),
      )
    : null;
  let note: HTMLInputElement | null = null;
  let noteBlock: HTMLElement | null = null;
  if (o.note) {
    note = el('input', { id: `${id}-note`, autocomplete: 'off', placeholder: o.note.placeholder, value: o.note.value });
    noteBlock = el('div', {}, el('label', { htmlFor: note.id }, o.note.label, ' ', el('span', { className: 'optional' }, o.note.optional)), note);
    fields.push(note);
  }
  const okButton = el('button', { type: 'button', className: 'primary' }, o.ok);
  const cancelButton = el('button', { type: 'button' }, o.cancel);
  const removeButton = o.remove ? el('button', { type: 'button', className: 'quiet danger' }, o.remove) : null;
  dialog.append(
    el(
      'div',
      { className: 'name-dialog__body' },
      el('h2', { id: `${id}-title` }, o.title),
      o.text ? el('p', { className: 'hint' }, o.text) : null,
      sizeBlock,
      el('label', { htmlFor: name.id }, o.label),
      name,
      chips,
      noteBlock,
      el('div', { className: 'name-dialog__buttons' }, removeButton, el('span', { className: 'spacer' }), cancelButton, okButton),
    ),
  );
  fields.forEach((f, i) => {
    f.enterKeyHint = fields[i + 1] ? 'next' : 'done';
    f.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = fields[i + 1];
      if (next) {
        next.focus();
        next.scrollIntoView({ block: 'center' });
      } else dialog.close('ok');
    });
  });
  okButton.addEventListener('click', () => dialog.close('ok'));
  cancelButton.addEventListener('click', () => dialog.close('cancel'));
  removeButton?.addEventListener('click', () => dialog.close('remove'));
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      const how = dialog.returnValue;
      dialog.remove();
      if (how === 'remove') return resolve('remove');
      if (how !== 'ok') return resolve(null);
      resolve({
        name: name.value.trim() || o.value || o.placeholder,
        note: note?.value.trim() ?? '',
        size: a && b ? roughSize(parse(a.value), parse(b.value)) : null,
      });
    });
    dialog.returnValue = '';
    dialog.showModal();
    fields[0].focus();
  });
}

export interface MenuItem {
  label: string;
  act: () => void;
  danger?: boolean;
}

/** A small menu below a "⋯" button; Esc or a click elsewhere closes it, focus goes back. */
export function openMenu(button: HTMLElement, items: MenuItem[]) {
  document.querySelector('.entry-menu')?.remove();
  const menu = el('div', { className: 'entry-menu' });
  menu.setAttribute('role', 'menu');
  const close = (back = true) => {
    menu.remove();
    removeEventListener('pointerdown', outside, true);
    button.setAttribute('aria-expanded', 'false');
    if (back) button.focus();
  };
  const outside = (e: Event) => {
    if (!menu.contains(e.target as Node) && e.target !== button) close(false);
  };
  for (const item of items) {
    const row = el('button', { type: 'button', className: item.danger ? 'danger' : '' }, item.label);
    row.setAttribute('role', 'menuitem');
    row.addEventListener('click', () => {
      close(false);
      item.act();
    });
    menu.append(row);
  }
  menu.addEventListener('keydown', (e) => {
    const rows = [...menu.querySelectorAll<HTMLButtonElement>('button')];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      rows[(at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length].focus();
    }
  });
  document.body.append(menu);
  const r = button.getBoundingClientRect();
  menu.style.top = `${r.bottom + 4 + scrollY}px`;
  menu.style.left = `${Math.max(8, Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + scrollX}px`;
  button.setAttribute('aria-expanded', 'true');
  addEventListener('pointerdown', outside, true);
  menu.querySelector<HTMLButtonElement>('button')?.focus();
}
