export function isLocalHost(host: string): boolean {
  return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
}

/** Hostnames the app is served on over HTTPS, behind nginx. */
const PUBLIC_HOSTS = ["uatpathology.indiraivf.in"];

export function isPublicHost(host: string): boolean {
  return PUBLIC_HOSTS.includes(host);
}
