// The IRIS 5 addresses. A shared story is read only at /iris5/read/<id>/<version>: each share has its own address,
// and an address without a version (made before this rule) shows "not available".
export function irisRoute(pathname) {
  const reading = /^\/iris5\/read\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?\/?$/.exec(pathname);
  if (reading) return { page: 'read', id: reading[1], version: reading[2] || null };
  if (/^\/iris5\/example\/?$/.test(pathname)) return { page: 'example' };
  if (/^\/iris5\/start\/?$/.test(pathname)) return { page: 'start' };
  if (/^\/iris5\/?$/.test(pathname)) return { page: 'author' };
  return null;
}
export const readAddress = (id, version) => `/iris5/read/${id}/${version}`;
