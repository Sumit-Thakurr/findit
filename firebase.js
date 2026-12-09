// FindIt Firebase client setup.
// Firebase web config identifies this app; it is not a service-account secret.
// Keep Firestore Security Rules enabled and never put Admin SDK credentials here.

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDQlX9o88ybrgD0aCOvlKRvAuGeZEqweco",
  authDomain: "findit-b3b26.firebaseapp.com",
  projectId: "findit-b3b26",
  storageBucket: "findit-b3b26.firebasestorage.app",
  messagingSenderId: "517814533989",
  appId: "1:517814533989:web:de9a4bc5fbe1afd3e06b8c"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Expose services for the current vanilla-JavaScript app.
// New modules can import { app, auth, db } from "./firebase.js".
window.finditFirebase = { app, auth, db };

export { app, auth, db };
