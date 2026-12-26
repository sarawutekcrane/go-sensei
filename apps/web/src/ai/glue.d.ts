declare module 'virtual:katago-glue' {
  interface KataGoModule {
    FS: { writeFile(path: string, data: Uint8Array): void };
    ccall(name: string, returns: string, argTypes: string[], args: unknown[]): unknown;
  }
  export default function create(options: {
    instantiateWasm(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void): void;
    print(text: string): void;
    printErr(text: string): void;
  }): Promise<KataGoModule>;
}
