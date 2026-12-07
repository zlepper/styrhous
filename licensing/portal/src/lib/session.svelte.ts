import { createContext } from 'svelte';
import {
  createPortalApi,
  PortalAuthenticationRequiredError,
  portalErrorMessage,
  type AuthenticationSession
} from './api.js';

/** The signed-in user, shared by the portal header and pages. */
export class PortalSession {
  readonly #api = createPortalApi();

  current = $state<AuthenticationSession | null>(null);
  loading = $state(true);
  error = $state<string | null>(null);
  /** Set while a page asks the user to sign in, which replaces the portal header. */
  signInShown = $state(false);

  readonly email = $derived(this.current?.authenticated ? (this.current.email ?? null) : null);

  async load(): Promise<void> {
    this.loading = true;
    this.error = null;
    try {
      this.current = await this.#api.getAuthenticationSession();
    } catch (reason) {
      this.error = portalErrorMessage(reason);
    } finally {
      this.loading = false;
    }
  }

  async signOut(): Promise<void> {
    try {
      await this.#api.signOut();
    } catch (error) {
      // An expired session is already signed out.
      if (!(error instanceof PortalAuthenticationRequiredError)) throw error;
    }
    this.end();
  }

  /** Forgets the user after signing out, or when the service reports an expired session. */
  end(): void {
    this.current = {
      authenticated: false,
      configuredProviders: this.current?.configuredProviders ?? []
    };
  }
}

export const [getPortalSession, setPortalSession] = createContext<PortalSession>();
