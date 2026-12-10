import { auth, db } from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const form = document.getElementById("vendorAuthForm");
const title = document.getElementById("vendorAuthTitle");
const intro = document.getElementById("vendorAuthIntro");
const nameLabel = document.getElementById("vendorNameLabel");
const nameInput = document.getElementById("vendorOwnerName");
const phoneLabel = document.getElementById("vendorPhoneLabel");
const phoneInput = document.getElementById("vendorPhone");
const emailInput = document.getElementById("vendorEmail");
const passwordInput = document.getElementById("vendorPassword");
const submit = document.getElementById("vendorAuthSubmit");
const switchButton = document.getElementById("vendorAuthSwitch");
const message = document.getElementById("vendorAuthMessage");
let registerMode = false;

function showMessage(value, error = false) {
  message.textContent = value;
  message.style.color = error ? "#b33c2e" : "#236b3b";
}
function setMode(register) {
  registerMode = register;
  title.innerHTML = register ? 'Vendor <em>Registration</em>' : 'Vendor <em>Login</em>';
  intro.textContent = register ? "Create a separate FindIt vendor account. Customer accounts are not used for vendor access." : "Sign in with your vendor account.";
  nameLabel.hidden = !register;
  nameInput.required = register;
  phoneLabel.hidden = !register;
  phoneInput.required = register;
  passwordInput.autocomplete = register ? "new-password" : "current-password";
  submit.textContent = register ? "Create vendor account" : "Vendor login";
  switchButton.textContent = register ? "Already registered? Vendor login" : "New vendor? Create a vendor account";
  showMessage("");
}
switchButton.addEventListener("click", () => setMode(!registerMode));

form.addEventListener("submit", async event => {
  event.preventDefault();
  submit.disabled = true;
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (registerMode) {
      const ownerName = nameInput.value.trim();
      const phone = phoneInput.value.trim();
      if (!ownerName) throw new Error("Enter the owner name.");
      if (!phone) throw new Error("Enter your mobile number.");
      localStorage.setItem("findit-vendor-phone", phone);
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName: ownerName });
      await sendEmailVerification(credential.user);
      await signOut(auth);
      showMessage("Vendor account created. Please verify your email using the verification link, then log in here and complete your vendor application.");
    } else {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      if (!credential.user.emailVerified) {
        await sendEmailVerification(credential.user);
        await signOut(auth);
        showMessage("Email is not verified yet. We have sent a verification link. Verify it, then log in again.", true);
        return;
      }
      const application = await getDoc(doc(db, "vendorApplications", credential.user.uid));
      window.location.replace(application.exists() ? "vendor-dashboard.html" : "vendor.html");
    }
  } catch (error) {
    console.error("Vendor authentication error:", error);
    showMessage("Could not continue: " + (error.code || error.message), true);
  } finally {
    submit.disabled = false;
  }
});
setMode(false);

const vendorParams = new URLSearchParams(window.location.search);
const phoneFromStart = vendorParams.get("phone");
if (phoneFromStart) {
  phoneInput.value = phoneFromStart;
  setMode(true);
}
