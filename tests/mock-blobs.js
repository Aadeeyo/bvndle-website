export const state = { value: null, etag: '"1"', reads: 0 };
export function getStore() {
  return { async getWithMetadata(key, { etag } = {}) {
    state.reads++;
    if (!state.value) return null;
    if (etag && etag === state.etag) return { data: null, etag, metadata: {} };
    return { data: state.value, etag: state.etag, metadata: {} };
  } };
}
