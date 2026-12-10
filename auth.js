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
let isSubmittingAuth = false;

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

async function ensureCustomerProfile(user, fullName = "") {
  const profileRef = doc(db, "users", user.uid);
  const profile = await getDoc(profileRef);

  if (!profile.exists()) {
    await setDoc(profileRef, {
      uid: user.uid,
      name: fullName || user.displayName || "",
      email: user.email || "",
      role: "customer",
      createdAt: serverTimestamp()
    });
  }
  return profile.exists() ? "Existing customer profile found." : "Customer profile successfully saved to Firestore.";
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
  isSubmittingAuth = true;
  showMessage(isRegisterMode ? "Creating your account…" : "Logging you in…");
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    let user;
    if (isRegisterMode) {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      user = credential.user;
    } else {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      user = credential.user;
    }
    const result = await ensureCustomerProfile(user, isRegisterMode ? nameInput.value.trim() : "");
    showMessage(isRegisterMode ? "Account created. " + result : "Login successful. " + result);
    window.location.replace("index.html");
  } catch (error) {
    console.error("FindIt profile save failed:", error);
    showMessage("Firestore/profile error: " + (error.code || error.message), true);
  } finally {
    isSubmittingAuth = false;
    submitButton.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  if (user && !isSubmittingAuth) {
    window.location.replace("index.html");
    return;
  }
  const isSignedIn = Boolean(user);
  form.style.display = isSignedIn ? "none" : "grid";
  modeSwitch.style.display = isSignedIn ? "none" : "inline-block";
  signedInPanel.style.display = isSignedIn ? "block" : "none";
  if (!user) return;

  signedInEmail.textContent = user.email || "Signed-in user";
  showMessage("Signed in. Checking your Firestore customer profile…");
  try {
    const result = await ensureCustomerProfile(user);
    showMessage(result);
  } catch (error) {
    console.error("FindIt profile check failed:", error);
    showMessage("Signed in, but Firestore failed: " + (error.code || error.message), true);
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
