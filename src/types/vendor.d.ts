declare module 'shpjs' {
  type ShpBuffer = ArrayBuffer | DataView;
  interface ShpInput {
    shp: ShpBuffer;
    dbf?: ShpBuffer;
    prj?: ShpBuffer | string;
    cpg?: ShpBuffer | string;
  }
  const shp: {
    (input: ArrayBuffer | string | ShpInput): Promise<unknown>;
    parseShp: (buffer: ShpBuffer, prj?: string) => unknown[];
    parseDbf: (buffer: ShpBuffer, cpg?: string) => unknown[];
  };
  export function parseShp(buffer: ShpBuffer, prj?: string): unknown[];
  export function parseDbf(buffer: ShpBuffer, cpg?: string): unknown[];
  export default shp;
}

declare module 'shp-write' {
  const shpwrite: {
    download: (geojson: unknown, options?: { filename?: string; outputType?: string }) => void;
    zip: (geojson: unknown, options?: Record<string, unknown>) => string;
  };
  export default shpwrite;
}

declare module 'shp-write/src/write.js' {
  interface ShpFiles {
    shp: { buffer: ArrayBuffer };
    shx: { buffer: ArrayBuffer };
    dbf: { buffer: ArrayBuffer };
    prj: string;
  }
  const write: (
    rows: Record<string, unknown>[],
    type: string,
    geometries: unknown[],
    callback: (err: Error | null, files: ShpFiles) => void,
  ) => void;
  export default write;
}
