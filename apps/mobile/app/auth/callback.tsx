import { Redirect } from 'expo-router';

// `kaihuman://auth/callback?code=...` also reaches expo-router as a path. Only the login screen that
// started the sign-in redeems the code (it holds the PKCE verifier); this only stops "Unmatched route".
export default function AuthCallback() {
  return <Redirect href="/" />;
}
