declare module '@garmin/fitsdk' {
  export const Stream: { fromByteArray(bytes: number[]): unknown };
  export class Decoder {
    constructor(stream: unknown);
    isFIT(): boolean;
    checkIntegrity(): boolean;
    read(): { messages: { recordMesgs?: Record<string, unknown>[]; sessionMesgs?: Record<string, unknown>[] }; errors: unknown[] };
  }
}
