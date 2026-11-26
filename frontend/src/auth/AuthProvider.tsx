// Session state for the whole app (team plan F3; api-integration-contract.md §4).
// - Listens to Supabase's onAuthStateChange, which also delivers the saved session at startup.
// - Lets a session in only when the email is verified and ends in @students.towson.edu.
// - Hands the session's access token to the Express API client (src/api/auth.ts).
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { setAuthSessionProvider } from '../api/auth';
import { isMockApi } from '../api/config';
import { getSupabase } from '../lib/supabase';
import { MOCK_USER_ID } from '../listings/model';
import {
  AUTH_MESSAGES, checkSessionUser, isExistingAccountSignUp, loginErrorMessage, normalizeEmail,
  resendErrorMessage, signUpErrorMessage,
} from './rules';
import { createSupabaseSessionProvider } from './sessionProvider';

/**
 * - `loading`: reading the saved session
 * - `signedOut` / `signedIn`: normal states
 * - `unconfigured`: Supabase env vars missing and the app talks to Express, so nobody can log in
 * - `mockPreview`: Supabase env vars missing in mock mode; the prototype runs without login (development only)
 */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'unconfigured' | 'mockPreview';

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthResult {
  error?: string;
}

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  /** Why a session was refused (unverified or non-Towson), shown on the login screen. */
  notice: string;
  clearNotice(): void;
  signIn(email: string, password: string): Promise<AuthResult>;
  /** `checkEmail: true` when the verification email was sent. */
  signUp(email: string, password: string): Promise<AuthResult & { checkEmail?: boolean }>;
  resendVerification(email: string): Promise<AuthResult>;
  signOut(): Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [notice, setNotice] = useState('');
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      if (isMockApi()) {
        userIdRef.current = MOCK_USER_ID;
        setUser({ id: MOCK_USER_ID, email: '' });
        setStatus('mockPreview');
      } else {
        setStatus('unconfigured');
      }
      return;
    }

    setAuthSessionProvider(createSupabaseSessionProvider(supabase.auth, () => userIdRef.current));

    function apply(session: Session | null) {
      const check = checkSessionUser(session?.user);
      if (session && check === 'ok') {
        userIdRef.current = session.user.id;
        setUser({ id: session.user.id, email: session.user.email ?? '' });
        setStatus('signedIn');
        return;
      }
      userIdRef.current = null;
      setUser(null);
      setStatus('signedOut');
      if (session) {
        // A session that must not enter the app (REQ-01.6): end it on this device. Deferred, because
        // supabase-js asks callers not to await other auth calls inside onAuthStateChange.
        setNotice(check === 'unverified' ? AUTH_MESSAGES.sessionNotVerified : AUTH_MESSAGES.sessionNotTowson);
        setTimeout(() => void supabase?.auth.signOut({ scope: 'local' }), 0);
      }
    }

    // Fires INITIAL_SESSION first (the saved session, or null), then SIGNED_IN / SIGNED_OUT /
    // TOKEN_REFRESHED / USER_UPDATED as they happen.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
    return () => {
      data.subscription.unsubscribe();
      setAuthSessionProvider(null);
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const supabase = getSupabase();
    const notConfigured = { error: AUTH_MESSAGES.notConfigured };

    return {
      status,
      user,
      notice,
      clearNotice: () => setNotice(''),

      async signIn(email, password) {
        if (!supabase) return notConfigured;
        setNotice('');
        try {
          const { data, error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
          if (error) return { error: loginErrorMessage(error) };
          const check = checkSessionUser(data.user);
          if (check !== 'ok') {
            await supabase.auth.signOut({ scope: 'local' });
            setNotice('');
            return { error: check === 'unverified' ? AUTH_MESSAGES.notVerified : AUTH_MESSAGES.sessionNotTowson };
          }
          return {};
        } catch (error) {
          return { error: loginErrorMessage(error) };
        }
      },

      async signUp(email, password) {
        if (!supabase) return notConfigured;
        setNotice('');
        try {
          const { data, error } = await supabase.auth.signUp({ email: normalizeEmail(email), password });
          if (error) return { error: signUpErrorMessage(error) };
          if (isExistingAccountSignUp(data.user)) return { error: AUTH_MESSAGES.alreadyRegistered };
          // With "Confirm email" on (the approved setting), Supabase returns no session here. If a
          // session comes back for an unverified user anyway, the auth listener ends it.
          if (data.session && checkSessionUser(data.user) === 'ok') return {};
          return { checkEmail: true };
        } catch (error) {
          return { error: signUpErrorMessage(error) };
        }
      },

      async resendVerification(email) {
        if (!supabase) return notConfigured;
        try {
          const { error } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email) });
          return error ? { error: resendErrorMessage(error) } : {};
        } catch (error) {
          return { error: resendErrorMessage(error) };
        }
      },

      async signOut() {
        if (!supabase) return {};
        try {
          // On failure supabase-js keeps the session, so the student stays logged in (REQ-12.7).
          // On success the auth listener clears state and the login screen appears (REQ-12.4-5).
          const { error } = await supabase.auth.signOut();
          return error ? { error: AUTH_MESSAGES.logoutFailed } : {};
        } catch {
          return { error: AUTH_MESSAGES.logoutFailed };
        }
      },
    };
  }, [status, user, notice]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
