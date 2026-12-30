/** Copied from Self-Study Office (src/shared/formula engine). Only what chatFiles uses is declared. */
export declare class Sheet { cells: Map<number, { v?: unknown; f?: string }>; name: string }
export declare class Workbook { sheets: Sheet[]; addSheet(name: string): unknown; value(sheet: Sheet, r: number, c: number): unknown }
export declare function isErr(v: unknown): v is { error: string };
export declare function idxToCol(i: number): string;
