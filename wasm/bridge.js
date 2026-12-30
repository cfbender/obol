export function createApp({ exports: wasm }) {
  if (typeof wasm.__wasm_call_ctors === 'function') {
    wasm.__wasm_call_ctors();
  }
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let capacity = 65536;

  function allocate(size) {
    const ptr = wasm.blood_alloc(size, 16) >>> 0;
    if (!ptr) throw new Error('Obol Wasm out of memory');
    return ptr;
  }

  let handle = wasm.open_app();

  function dispatch(action) {
    if (!handle) throw new Error('Obol Wasm session closed');
    const bytes = encoder.encode(JSON.stringify(action));
    const input = allocate(bytes.length || 1);
    try {
      if (bytes.length) {
        new Uint8Array(wasm.memory.buffer, input, bytes.length).set(bytes);
      }
      for (let size = capacity; ;) {
        const output = allocate(size);
        let length;
        try {
          length = wasm.reduce_app(handle, input, bytes.length, output, size) >>> 0;
          if (!length) throw new Error('Obol Wasm rejected action');
          if (length <= size) {
            return JSON.parse(decoder.decode(new Uint8Array(wasm.memory.buffer, output, length)));
          }
        } finally {
          wasm.blood_free(output, size);
        }
        size = length * 2;
        capacity = size;
      }
    } finally {
      wasm.blood_free(input, bytes.length || 1);
    }
  }

  function close() {
    if (handle) wasm.close_app(handle);
    handle = 0n;
  }

  return { dispatch, close };
}
