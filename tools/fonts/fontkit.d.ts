declare module "fontkit" {
  export interface Font {
    readonly familyName: string;
    readonly subfamilyName: string;
    readonly numGlyphs: number;
    hasGlyphForCodePoint(codePoint: number): boolean;
    close?(): void;
  }

  export interface FontCollection {
    readonly fonts: Font[];
  }

  export function openSync(
    file: string,
    postscriptName?: string,
  ): Font | FontCollection;
}
