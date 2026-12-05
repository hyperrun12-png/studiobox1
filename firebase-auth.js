import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const firebaseConfig = {
  apiKey: 'AIzaSyAfUm6qlm6oGR-VaT1BEcFZFe-eKiNIUSE',
  authDomain: 'studiobox-ea9e8.firebaseapp.com',
  projectId: 'studiobox-ea9e8',
  storageBucket: 'studiobox-ea9e8.firebasestorage.app',
  messagingSenderId: '197025335908',
  appId: '1:197025335908:web:742e6f10a6816c4fbbad71',
  measurementId: 'G-1NDPYXNSF6'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
window.StudioBoxAuth = {
  getIdToken: async () => auth.currentUser ? auth.currentUser.getIdToken() : ''
};
const pendingEmailKey = 'studiobox.firebase.emailForSignIn';
const pendingNameKey = 'studiobox.firebase.nameForSignIn';

function setAuthMessage(form, message, isError = false) {
  const node = form?.querySelector('[data-auth-message]');
  if (!node) return;
  node.textContent = message;
  node.classList.toggle('error', isError);
}

function showIndexMessage(message, isError = false) {
  const summary = document.getElementById('accountSummary');
  if (!summary) return;
  summary.textContent = message;
  summary.classList.toggle('error', isError);
}

function renderIndexUser(user) {
  const headerLinks = [
    document.getElementById('headerLoginLink'),
    document.getElementById('headerSignupLink')
  ].filter(Boolean);
  const headerUser = document.getElementById('headerUser');
  const headerName = document.getElementById('headerUserName');
  const headerInitial = document.getElementById('headerUserInitial');
  const headerAvatar = document.getElementById('headerUserAvatar');
  const summary = document.getElementById('accountSummary');
  const signedOutActions = document.getElementById('signedOutActions');
  const signedInActions = document.getElementById('signedInActions');
  if (!headerUser || !summary || !signedOutActions || !signedInActions) return;

  headerLinks.forEach(link => { link.hidden = Boolean(user); });
  headerUser.hidden = !user;
  signedOutActions.hidden = Boolean(user);
  signedInActions.hidden = !user;

  if (!user) {
    summary.textContent = 'Every StudioBox tool is free to use. Your favorites and recent tools stay on this device.';
    headerAvatar.hidden = true;
    headerInitial.hidden = false;
    window.dispatchEvent(new CustomEvent('StudioBoxAuthChanged', { detail: null }));
    return;
  }

  const name = user.displayName || user.email || 'StudioBox member';
  headerName.textContent = name;
  headerInitial.textContent = name.trim().charAt(0).toUpperCase() || 'S';
  summary.textContent = `Signed in as ${name}. Your StudioBox account is connected.`;
  if (user.photoURL) {
    headerAvatar.src = user.photoURL;
    headerAvatar.hidden = false;
    headerInitial.hidden = true;
    headerAvatar.onerror = () => {
      headerAvatar.hidden = true;
      headerInitial.hidden = false;
    };
  } else {
    headerAvatar.removeAttribute('src');
    headerAvatar.hidden = true;
    headerInitial.hidden = false;
  }
  window.dispatchEvent(new CustomEvent('StudioBoxAuthChanged', {
    detail: {
      uid: user.uid,
      displayName: user.displayName || '',
      email: user.email || '',
      phoneNumber: user.phoneNumber || '',
      photoURL: user.photoURL || ''
    }
  }));
}

async function logout() {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('StudioBox sign-out failed.', error);
    showIndexMessage(error.message || 'Could not sign out. Try again.', true);
  }
}

function setupIndexAccount() {
  if (!document.getElementById('headerUser')) return;
  onAuthStateChanged(auth, renderIndexUser, error => {
    console.error('Could not read the StudioBox Firebase session.', error);
    showIndexMessage(error.message || 'Could not restore your sign-in.', true);
  });
  document.getElementById('headerLogoutButton')?.addEventListener('click', logout);
  document.getElementById('sidebarLogoutButton')?.addEventListener('click', logout);
  completeEmailLinkSignIn();
}

async function completeEmailLinkSignIn() {
  if (!isSignInWithEmailLink(auth, window.location.href)) return;

  let email = '';
  let pendingName = '';
  try {
    email = localStorage.getItem(pendingEmailKey) || '';
    pendingName = localStorage.getItem(pendingNameKey) || '';
  } catch (error) {
    console.warn('Could not read the saved StudioBox email-link details.', error);
  }
  if (!email) {
    email = window.prompt('Confirm the email address where you received this sign-in link:')?.trim() || '';
  }
  if (!email) {
    showIndexMessage('Enter the email address that received this sign-in link to continue.', true);
    return;
  }

  showIndexMessage('Verifying your email sign-in link…');
  try {
    const result = await signInWithEmailLink(auth, email, window.location.href);
    if (pendingName && !result.user.displayName) {
      await updateProfile(result.user, { displayName: pendingName });
      renderIndexUser(result.user);
    }
    try {
      localStorage.removeItem(pendingEmailKey);
      localStorage.removeItem(pendingNameKey);
    } catch (error) {
      console.warn('Could not clear the saved StudioBox email-link details.', error);
    }
    const cleanUrl = new URL('index.html', window.location.href);
    window.history.replaceState({}, document.title, cleanUrl.pathname);
  } catch (error) {
    console.error('StudioBox email-link sign-in failed.', error);
    showIndexMessage(error.message || 'This sign-in link could not be verified. Request a new link.', true);
  }
}

function setupEmailLinkForm(form) {
  const emailInput = form.querySelector('[name="identifier"]');
  const nameInput = form.querySelector('[name="fullName"]');
  const sendButton = form.querySelector('[data-send-otp]');
  const mode = form.dataset.authMode;
  const terms = form.querySelector('[name="acceptTerms"]');
  if (!emailInput || !sendButton) return;

  form.addEventListener('submit', event => {
    event.preventDefault();
    sendButton.click();
  });

  sendButton.addEventListener('click', async () => {
    const email = emailInput.value.trim().toLowerCase();
    if (mode === 'signup' && terms && !terms.checked) {
      setAuthMessage(form, 'Accept the Terms of Service and Privacy Policy to create an account.', true);
      terms.focus();
      return;
    }
    if (mode === 'signup' && nameInput && !nameInput.value.trim()) {
      setAuthMessage(form, 'Enter your full name.', true);
      nameInput.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthMessage(form, 'Enter a valid email address.', true);
      emailInput.focus();
      return;
    }

    sendButton.disabled = true;
    setAuthMessage(form, 'Sending your secure sign-in link…');
    try {
      const completionUrl = new URL('index.html?authAction=email-link', window.location.href);
      await sendSignInLinkToEmail(auth, email, {
        url: completionUrl.href,
        handleCodeInApp: true
      });
      try {
        localStorage.setItem(pendingEmailKey, email);
        if (mode === 'signup' && nameInput) localStorage.setItem(pendingNameKey, nameInput.value.trim());
        else localStorage.removeItem(pendingNameKey);
      } catch (error) {
        console.warn('Could not save the StudioBox email-link details in this browser.', error);
      }
      setAuthMessage(form, `Sign-in link sent to ${email}. Open it to finish signing in.`);
    } catch (error) {
      console.error('StudioBox could not send an email sign-in link.', error);
      setAuthMessage(form, error.message || 'Could not send the sign-in link. Check your email and try again.', true);
    } finally {
      sendButton.disabled = false;
    }
  });
}

function setupGoogleSignIn(button) {
  const form = document.querySelector('[data-auth-form]');
  button.addEventListener('click', async () => {
    button.disabled = true;
    setAuthMessage(form, 'Connecting to Google…');
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      window.location.assign(new URL('index.html', window.location.href).href);
    } catch (error) {
      console.error('StudioBox Google sign-in failed.', error);
      setAuthMessage(form, error.message || 'Google sign-in could not start. Try again.');
      button.disabled = false;
    }
  });
}

document.querySelectorAll('[data-auth-form]').forEach(setupEmailLinkForm);
document.querySelectorAll('[data-google-signin]').forEach(setupGoogleSignIn);
setupIndexAccount();
