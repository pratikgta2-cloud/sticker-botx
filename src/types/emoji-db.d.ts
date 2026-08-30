declare module "emoji-db" {
  interface EmojiResult {
    offset: number;
    length: number;
    found: string;
  }
  interface SearchOptions {
    input: string;
    fixCodePoints?: boolean;
  }
  class EmojiDb {
    constructor(opts?: Record<string, unknown>);
    searchFromText(opts: SearchOptions): EmojiResult[];
    toCodePoint(input: string): string;
    fromCodePoint(input: string): string;
  }
  export default EmojiDb;
}
