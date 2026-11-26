// Supabase client for authentication (api-integration-contract.md §4, team plan F2).
// Listing data still goes through Express (contract §2); this client is used for Auth only for now.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { getSupabaseConfig, isSupabaseConfigured } from '../api/config';

let client: SupabaseClient | null = null;

/**
 * Web is rendered on the server first (`app.json` → web.output "server"), where there is no
 * `window` and AsyncStorage can't be used. There the client keeps no session; in Expo Go and in
 * the browser the session is saved with AsyncStorage and survives app reloads (REQ-02.4).
 */
const canPersist = Platform.OS !== 'web' || typeof window !== 'undefined';

/** The shared client, or null when EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY are not set. */
export function getSupabase(): SupabaseClient | null {
  if (client) return client;
  if (!isSupabaseConfigured()) return null;
  const { url, anonKey } = getSupabaseConfig();
  client = createClient(url, anonKey, {
    auth: {
      storage: canPersist ? AsyncStorage : undefined,
      autoRefreshToken: canPersist,
      persistSession: canPersist,
      detectSessionInUrl: false, // no deep links: the student returns to the app after verifying
    },
  });

  // Refresh tokens only while the app is in the foreground (Supabase/Expo guidance).
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', state => {
      if (state === 'active') void client?.auth.startAutoRefresh();
      else void client?.auth.stopAutoRefresh();
    });
  }
  return client;
}
