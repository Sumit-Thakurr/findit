import { auth, db } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const form = document.getElementById("authForm");
const nameInput = document.getElementById("fullName");
const nameLabel = document.getElementById("nameLabel");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const title = document.getElementById("authTitle");
const intro = document.getElementById("authIntro");
const submitButton = document.getElementById("submitButton");
const modeSwitch = document.getElementById("modeSwitch");
const message = document.getElementById("authMessage");
const signedInPanel = document.getElementById("signedInPanel");
const signedInEmail = document.getElementById("signedInEmail");
const signOutButton = document.getElementById("signOutButton");

let isRegisterMode = true;

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

function setMode(register) {
  isRegisterMode = register;
  title.textContent = register ? "Create your account" : "Welcome back";
  intro.textContent = register
    ? "Sign up to keep your bookings and favourites in one place."
    : "Log in to continue to your FindIt account.";
  submitButton.textContent = register ? "Create account" : "Log in";
  modeSwitch.textContent = register
    ? "Already have an account? Log in"
    : "New to FindIt? Create an account";
  nameLabel.style.display = register ? "block" : "none";
  nameInput.required = register;
  passwordInput.autocomplete = register ? "new-password" : "current-password";
  showMessage("");
}

modeSwitch.addEventListener("click", () => setMode(!isRegisterMode));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
  showMessage(isRegisterMode ? "Creating your account…" : "Logging you in…");
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (isRegisterMode) {
      const fullName = nameInput.value.trim();
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid,
        name: fullName,
        email,
        role: "customer",
        createdAt: serverTimestamp()
      });
      showMessage("Account and customer profile created successfully.");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      showMessage("Login successful.");
    }
  } catch (error) {
    const messages = {
      "auth/email-already-in-use": "This email already has an account. Try logging in.",
      "auth/invalid-email": "Please enter a valid email address.",
      "auth/weak-password": "Choose a stronger password with at least 6 characters.",
      "auth/invalid-credential": "Email or password is incorrect. Please try again.",
      "permission-denied": "Firestore blocked the profile save. Check the users collection security rules in Firebase.",
      "unavailable": "Firebase is temporarily unavailable. Check your connection and try again."
    };
    showMessage(messages[error.code] || error.message, true);
  } finally {
    submitButton.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  const isSignedIn = Boolean(user);
  form.style.display = isSignedIn ? "none" : "grid";
  modeSwitch.style.display = isSignedIn ? "none" : "inline-block";
  signedInPanel.style.display = isSignedIn ? "block" : "none";
  if (user) {
    signedInEmail.textContent = user.email || "Signed-in user";
    try {
      const profileRef = doc(db, "users", user.uid);
      const profile = await getDoc(profileRef);
      if (!profile.exists()) {
        await setDoc(profileRef, {
          uid: user.uid,
          name: user.displayName || "",
          email: user.email || "",
          role: "customer",
          createdAt: serverTimestamp()
        });
      }
      showMessage("Your account and customer profile are active.");
    } catch (error) {
      showMessage("You're logged in, but the profile could not be loaded. Check Firestore rules.", true);
    }
  }
});

signOutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
    setMode(false);
    showMessage("You have signed out.");
  } catch (error) {
    showMessage(error.message, true);
  }
});
