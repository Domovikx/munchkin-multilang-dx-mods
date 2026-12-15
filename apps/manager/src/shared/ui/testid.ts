/** Build a `data-testid` from a component ROOT constant (see architecture guard). */
export function testId(root: string, part?: string): string {
  return part ? `${root}--${part}` : root;
}

/** Base attributes for a component root: `data-testid="<ROOT>"`. */
export function rootTestId(root: string): { "data-testid": string } {
  return { "data-testid": root };
}
