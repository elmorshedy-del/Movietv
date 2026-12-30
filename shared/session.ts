export interface SiteSession {
  /** False until SITE_PASSWORD is set on the server; the site then stays closed. */
  hasPassword: boolean;
  signedIn: boolean;
}
