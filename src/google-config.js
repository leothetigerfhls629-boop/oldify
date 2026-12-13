// Google Calendar sync. Paste the OAuth "Client ID" from Google Cloud (it ends in .apps.googleusercontent.com).
// This is not a secret. Never put the "Client secret" here.
export const GOOGLE_CLIENT_ID = import.meta.env.DEV && localStorage.getItem('oldify-test-gid') || 'PASTE_ME';
