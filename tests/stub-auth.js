// Always logged in, as window.__user (set by the test page) or a default test user.
const user = window.__user || { uid: "me", email: "test@example.com", displayName: "Test Testesen", emailVerified: true };
export const getAuth = () => ({ currentUser: user });
export const onAuthStateChanged = (a, cb) => setTimeout(() => cb(user), 0);
export const signOut = async () => {}, signInWithPopup = async () => {};
export class GoogleAuthProvider {}
