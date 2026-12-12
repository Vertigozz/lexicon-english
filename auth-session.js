// Parse only the flags the UI needs. The auth client owns the actual tokens.
export function authLink({hash,search}) {
  const fragment = new URLSearchParams(hash.slice(1));
  const query = new URLSearchParams(search);
  return {
    emailLinkError:fragment.has('error_code') || query.has('error_code'),
    emailConfirmed:fragment.get('type') === 'signup' && fragment.has('access_token'),
    recoveryLink:fragment.get('type') === 'recovery' || query.has('reset-password')
  };
}

// A browser may deny access even when reading the sessionStorage property.
export function createAuthSession(browser) {
  const guestKey = 'lexicon-guest-mode';
  const recoveryKey = 'lexicon-recovering-user';
  function read(key) {
    try { return browser.sessionStorage.getItem(key) || ''; } catch { return ''; }
  }
  function write(key,value) {
    try {
      if (value) browser.sessionStorage.setItem(key,value);
      else browser.sessionStorage.removeItem(key);
    } catch { /* Continue with the in-memory state for this tab. */ }
  }
  let guest = read(guestKey) === '1';
  let recoveryUser = read(recoveryKey);
  return {
    get guest() { return guest; },
    get recoveryUser() { return recoveryUser; },
    setGuest(enabled) {
      guest = enabled;
      write(guestKey,enabled ? '1' : '');
    },
    setRecoveryUser(id) {
      recoveryUser = id;
      write(recoveryKey,id);
    }
  };
}
