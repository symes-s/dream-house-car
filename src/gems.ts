/** Coloured gem keys and matching gem doors. Pure state, no Phaser. */
export type GemColor = 'red' | 'blue' | 'green' | 'yellow';

export const GEM_COLORS: GemColor[] = ['red', 'blue', 'green', 'yellow'];

export const GEM_HEX: Record<GemColor, string> = {
  red: '#e8443a', blue: '#3f7be8', green: '#35b34a', yellow: '#f2c230',
};

export class GemState {
  private held = new Set<GemColor>();
  private opened = new Set<string>();

  collect(c: GemColor): boolean {
    const isNew = !this.held.has(c);
    this.held.add(c);
    return isNew;
  }
  has(c: GemColor): boolean {
    return this.held.has(c);
  }
  /** Try a door (identified by `id`): it opens if she holds its colour. Gems are kept, so every door of that colour opens. */
  tryOpen(id: string, c: GemColor): boolean {
    if (this.opened.has(id)) return true;
    if (!this.held.has(c)) return false;
    this.opened.add(id);
    return true;
  }
  isOpen(id: string): boolean {
    return this.opened.has(id);
  }
  list(): GemColor[] {
    return GEM_COLORS.filter((c) => this.held.has(c));
  }
}
