/**
 * The Doodle Make search bar is SLOW on purpose (the designer's rule): it makes you scroll through
 * the list instead of just searching. Pure timer logic, no DOM, so it can be tested.
 */
export function createSlowSearch(
  delayMs: number,
  onResults: (query: string) => void,
  onThinking: (on: boolean) => void,
): { submit(query: string): void; cancel(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    onThinking(false);
  };
  return {
    submit(query) {
      if (timer !== undefined) clearTimeout(timer); // a newer search replaces the old one
      else onThinking(true);
      timer = setTimeout(() => {
        timer = undefined;
        onThinking(false);
        onResults(query);
      }, delayMs);
    },
    cancel: stop,
  };
}
