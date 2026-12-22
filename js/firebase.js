// The only file that touches the Firebase SDK. Keep the version in sync with SDK in sw.js and the import maps in tests/.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "../firebase-config.js";

export { onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
export { onSnapshot, query, where, setDoc, updateDoc, deleteDoc, doc, writeBatch, runTransaction, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
export const usersCol = collection(db, "users");
export const roomsCol = collection(db, "rooms");
export const desksCol = collection(db, "desks");
export const roomDaysCol = collection(db, "roomDays");
export const deskSlotsCol = collection(db, "deskSlots");
export const settingsCol = collection(db, "settings");
