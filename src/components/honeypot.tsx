/**
 * Trap for spam robots, which fill in every field they find in the page source. `hidden` (display: none) takes it away
 * from everybody else: screen, keyboard and screen readers. No label, and a name that browsers never auto-fill.
 */
export function Honeypot() {
  return (
    <div hidden>
      <input name="leave_empty" type="text" tabIndex={-1} autoComplete="off" />
    </div>
  );
}
