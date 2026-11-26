// Log in / Register screen (team plan F4; REQ-01, REQ-02). Uses the app's existing styles
// (styles.headline, ui.input, ui.label, Action) so it matches the rest of TU Marketplace.
import { useState } from 'react';
import {
  Keyboard, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StatusBar, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { styles } from '../listings/styles';
import { Action, ui } from '../listings/ui';
import { useAuth } from './AuthProvider';
import { AUTH_MESSAGES, MIN_PASSWORD_LENGTH, validateAuthForm, type AuthFieldErrors, type AuthMode } from './rules';

function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return <View style={ui.field}>
    <Text style={ui.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor="#888" autoCapitalize="none" autoCorrect={false}
      {...props} style={ui.input} />
    {error ? <Text style={ui.error}>{error}</Text> : null}
  </View>;
}

export function AuthScreen() {
  const auth = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Email waiting for verification after a successful registration. */
  const [pendingEmail, setPendingEmail] = useState('');
  const [resendNote, setResendNote] = useState('');

  const unconfigured = auth.status === 'unconfigured';

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrors({});
    setFormError('');
    setPassword('');
    setConfirmPassword('');
    auth.clearNotice();
  }

  async function submit() {
    if (busy) return;
    Keyboard.dismiss();
    setFormError('');
    auth.clearNotice();
    const nextErrors = validateAuthForm(mode, { email, password, confirmPassword });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    try {
      if (mode === 'login') {
        const result = await auth.signIn(email, password);
        if (result.error) setFormError(result.error);
        // On success the auth gate replaces this screen with the marketplace.
      } else {
        const result = await auth.signUp(email, password);
        if (result.error) setFormError(result.error);
        else if (result.checkEmail) {
          setPendingEmail(email.trim().toLowerCase());
          setPassword('');
          setConfirmPassword('');
          setResendNote('');
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy) return;
    setBusy(true);
    setResendNote('');
    const result = await auth.resendVerification(pendingEmail);
    setResendNote(result.error ?? AUTH_MESSAGES.resendSent);
    setBusy(false);
  }

  const message = formError || auth.notice;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <View style={styles.topRow}>
            <Text style={styles.brand}>TU Marketplace</Text>
            <View style={styles.towsonPill}><Text style={styles.towsonText}>TOWSON 🐯</Text></View>
          </View>
          <Text style={styles.homeDescription}>Buy and sell with Towson students.</Text>

          {pendingEmail ? (
            <>
              <Text style={styles.headline}>Check your email.</Text>
              <View style={ui.notice} accessibilityLiveRegion="polite">
                <Text>{AUTH_MESSAGES.checkEmail}</Text>
                <Text style={[ui.hint, { marginTop: 6 }]}>Sent to {pendingEmail}</Text>
              </View>
              {resendNote ? <Text accessibilityLiveRegion="polite" style={[ui.hint, { marginBottom: 12 }]}>{resendNote}</Text> : null}
              <View style={{ gap: 10 }}>
                <Action label="I verified my email — Log in" onPress={() => {
                  setEmail(pendingEmail);
                  setPendingEmail('');
                  switchMode('login');
                }} />
                <Action secondary label={busy ? 'Sending…' : 'Resend verification email'} disabled={busy} onPress={() => void resend()} />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.headline}>{mode === 'login' ? 'Log in.' : 'Create your account.'}</Text>
              <Text style={styles.subtitle}>
                {mode === 'login'
                  ? 'Use your Towson student email and password.'
                  : `Use your @students.towson.edu email and a password with at least ${MIN_PASSWORD_LENGTH} characters.`}
              </Text>

              {unconfigured ? (
                <View style={ui.notice} accessibilityRole="alert"><Text style={ui.error}>{AUTH_MESSAGES.notConfigured}</Text></View>
              ) : null}
              {message ? (
                <View style={ui.notice} accessibilityRole="alert">
                  <Text style={ui.error}>{message}</Text>
                  {message === AUTH_MESSAGES.notVerified || message === AUTH_MESSAGES.sessionNotVerified ? (
                    <View style={{ marginTop: 10 }}>
                      <Action secondary label="Resend verification email" disabled={busy} onPress={() => {
                        const normalized = email.trim().toLowerCase();
                        if (!normalized) { setErrors({ email: AUTH_MESSAGES.emailRequired }); return; }
                        setPendingEmail(normalized);
                        void (async () => {
                          setBusy(true);
                          const result = await auth.resendVerification(normalized);
                          setResendNote(result.error ?? AUTH_MESSAGES.resendSent);
                          setBusy(false);
                        })();
                      }} />
                    </View>
                  ) : null}
                </View>
              ) : null}

              <Field label="Towson email" value={email} onChangeText={value => { setEmail(value); setErrors(p => ({ ...p, email: undefined })); }}
                error={errors.email} keyboardType="email-address" autoComplete="email" textContentType="username"
                placeholder="you@students.towson.edu" returnKeyType="next" />
              <Field label="Password" value={password} onChangeText={value => { setPassword(value); setErrors(p => ({ ...p, password: undefined })); }}
                error={errors.password} secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                textContentType={mode === 'login' ? 'password' : 'newPassword'}
                returnKeyType={mode === 'login' ? 'go' : 'next'} onSubmitEditing={mode === 'login' ? () => void submit() : undefined} />
              {mode === 'register' ? (
                <Field label="Confirm password" value={confirmPassword}
                  onChangeText={value => { setConfirmPassword(value); setErrors(p => ({ ...p, confirmPassword: undefined })); }}
                  error={errors.confirmPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword"
                  returnKeyType="go" onSubmitEditing={() => void submit()} />
              ) : null}

              <View style={{ gap: 10 }}>
                <Action label={busy ? (mode === 'login' ? 'Logging in…' : 'Creating account…') : (mode === 'login' ? 'Log In' : 'Create Account')}
                  disabled={busy || unconfigured} onPress={() => void submit()} />
                <Action secondary label={mode === 'login' ? 'New here? Create an account' : 'Already registered? Log in'}
                  disabled={busy} onPress={() => switchMode(mode === 'login' ? 'register' : 'login')} />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
