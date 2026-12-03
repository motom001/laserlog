// Number fields on phones (issue: no Enter key on the iPhone number pad). The iPhone's
// decimal pad has no Enter key and ignores enterkeyhint, so the button next to a number
// field is the way on. Pressing it must not close the keyboard: the field keeps the focus
// while the button is pressed, and gets it back after the press when it had it before.

/**
 * Keeps the keyboard up while `button` is pressed with `input` focused.
 * Returns a check for the click or submit handler: true when the press came while typing,
 * so the handler can hand the focus back to the field (or let the keyboard go when done).
 */
export function keepKeyboard(button: HTMLElement, input: HTMLInputElement): () => boolean {
  let typing = false;
  const hold = (e: Event) => {
    typing = document.activeElement === input;
    // No focus change on press: on phones the keyboard stays open.
    if (typing) e.preventDefault();
  };
  button.addEventListener('pointerdown', hold);
  button.addEventListener('mousedown', hold);
  return () => {
    const was = typing;
    typing = false;
    return was;
  };
}
