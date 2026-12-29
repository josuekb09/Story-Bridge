// A shared story is asked for as soon as the page starts, while the reader's code is still loading.
let early = null;
export function prefetchStory(id, version) {
  const url = `/api/iris5/reading/${id}/${version}`;
  early = { url, response: fetch(url, { cache: 'no-store' }).catch(() => null) };
}
// Used once, by the reader's first check; later checks fetch again.
export function takeEarly(url) {
  if (early?.url !== url) return null;
  const { response } = early; early = null; return response;
}
