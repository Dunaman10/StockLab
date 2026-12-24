/** Halaman yang punya versi offline (dipakai juga oleh public/sw.js). */
export function hasOfflineView(pathname: string): boolean {
  return (
    pathname.startsWith('/q/') ||
    ['/dashboard', '/scan', '/items', '/locations'].includes(pathname)
  );
}
