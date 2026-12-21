import { authStore, githubProfileStore } from '@kaihuman/core';
import { Button } from '@kaihuman/ui';
import { useState } from 'preact/hooks';
import { parseCliRequest, submitCliCallback } from '../lib/cli-callback';

const SHELL =
  'flex h-screen w-full flex-col items-center justify-center bg-[var(--los-bg)] text-[var(--los-fg)] font-sans';

export function AuthCli() {
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!authStore.isAuthenticated.value) {
    return (
      <div class={SHELL}>
        <div class="max-w-md space-y-8 rounded-lg border border-[var(--los-border)] bg-[var(--los-pane)] p-10 shadow-2xl text-center">
          <h2 class="text-2xl font-semibold text-[var(--los-fg)]">kaihuman CLI</h2>
          <p class="text-[var(--los-muted)]">
            Sign in to connect your terminal to your continuous improvement system.
          </p>
          <Button onClick={() => authStore.login()} label="Login to Continue" className="w-full" />
        </div>
      </div>
    );
  }

  const request = parseCliRequest(window.location.search);
  const error = request.ok ? errorMsg : request.message;
  if (error || !request.ok) {
    return (
      <div class={SHELL}>
        <div class="max-w-md space-y-4 p-10 text-center text-[var(--k-bad)]">
          <h2 class="text-2xl font-semibold">Error</h2>
          <p>{error}</p>
          <Button onClick={() => window.close()} label="Close Window" />
        </div>
      </div>
    );
  }

  // Only a click hands the token over: a link opened by a signed-in person must not do it alone.
  const approve = () => {
    const token = authStore.token.value;
    if (!token) {
      setErrorMsg('No token found');
      return;
    }
    try {
      submitCliCallback(document, {
        port: request.port,
        token,
        state: request.state,
        repo: githubProfileStore.currentRepo.value?.full_name || '',
      });
      setSent(true);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const login = authStore.user.value?.login;
  return (
    <div class={SHELL}>
      <div class="max-w-md space-y-4 p-10 text-center">
        {sent ? (
          <>
            <h2 class="text-2xl font-semibold text-[var(--los-fg)]">Signed in</h2>
            <p class="text-[var(--los-muted)]">Go back to your terminal.</p>
          </>
        ) : (
          <>
            <h2 class="text-2xl font-semibold text-[var(--los-fg)]">Sign in to the CLI?</h2>
            <p class="text-[var(--los-muted)]">
              A program on this computer (port {request.port}) asks to sign in
              {login ? ` as @${login}` : ''}. Only continue if you just ran `kaihuman login`.
            </p>
            <Button onClick={approve} label="Sign in" className="w-full" />
          </>
        )}
      </div>
    </div>
  );
}
