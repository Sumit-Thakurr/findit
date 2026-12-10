import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut, sendPasswordResetEmail, updateProfile } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const form = document.getElementById("profileForm");
const nameInput = document.getElementById("accountName");
const phoneInput = document.getElementById("accountPhone");
const emailInput = document.getElementById("accountEmail");
const message = document.getElementById("accountMessage");
const saveButton = document.getElementById("saveProfile");
const resetButton = document.getElementById("resetPasswordButton");
const photoInput = document.getElementById("accountPhotoInput");
const photoPreview = document.getElementById("accountPhotoPreview");
const photoButton = document.getElementById("uploadPhotoButton");
const photoMessage = document.getElementById("photoUploadMessage");
const CLOUDINARY_CLOUD_NAME = "depg6lz3";
const CLOUDINARY_UPLOAD_PRESET = "findit_listings";
let currentUser = null;

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.replace("auth.html");
    return;
  }
  currentUser = user;
  emailInput.value = user.email || "";
  try {
    const profileRef = doc(db, "users", user.uid);
    const snapshot = await getDoc(profileRef);
    const profile = snapshot.exists() ? snapshot.data() : {};
    nameInput.value = profile.name || user.displayName || "";
    phoneInput.value = profile.phone || user.phoneNumber || "";
    if (profile.profilePhoto) photoPreview.src = profile.profilePhoto;
  } catch (error) {
    console.error("Could not load account profile:", error);
    showMessage("Could not load profile details: " + (error.code || error.message), true);
  }
});

photoInput.addEventListener("change", () => {
  const file = photoInput.files?.[0];
  photoMessage.textContent = "";
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    photoInput.value = "";
    photoMessage.textContent = "Choose a JPG, PNG or WEBP image up to 5 MB.";
    return;
  }
  photoPreview.src = URL.createObjectURL(file);
});

photoButton.addEventListener("click", async () => {
  const file = photoInput.files?.[0];
  if (!currentUser) return;
  if (!file) {
    photoMessage.textContent = "Please choose a photo first.";
    return;
  }
  photoButton.disabled = true;
  photoMessage.textContent = "Uploading photo…";
  try {
    const body = new FormData();
    body.append("file", file);
    body.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    body.append("folder", "findit/profile-photos");
    const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, { method: "POST", body });
    const result = await response.json();
    if (!response.ok || !result.secure_url) throw new Error(result.error?.message || "Photo upload failed.");
    await setDoc(doc(db, "users", currentUser.uid), {
      profilePhoto: result.secure_url,
      updatedAt: serverTimestamp()
    }, { merge: true });
    photoPreview.src = result.secure_url;
    photoInput.value = "";
    photoMessage.textContent = "Profile photo updated successfully.";
  } catch (error) {
    console.error("Profile photo upload failed:", error);
    photoMessage.textContent = "Could not upload photo: " + (error.message || error.code);
  } finally {
    photoButton.disabled = false;
  }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return;
  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();
  const digits = phone.replace(/\D/g, "");
  if (!name) return showMessage("Please enter your name.", true);
  if (phone && (digits.length < 10 || digits.length > 13)) {
    return showMessage("Please enter a valid mobile number.", true);
  }
  saveButton.disabled = true;
  showMessage("Saving your profile…");
  try {
    await setDoc(doc(db, "users", currentUser.uid), {
      name,
      phone,
      email: currentUser.email || "",
      updatedAt: serverTimestamp()
    }, { merge: true });
    if (currentUser.displayName !== name) {
      await updateProfile(currentUser, { displayName: name });
    }
    showMessage("Profile updated successfully.");
  } catch (error) {
    console.error("Profile update failed:", error);
    showMessage("Could not save changes: " + (error.code || error.message), true);
  } finally {
    saveButton.disabled = false;
  }
});

resetButton.addEventListener("click", async () => {
  if (!currentUser?.email) return showMessage("No email address is linked to this account.", true);
  resetButton.disabled = true;
  try {
    await sendPasswordResetEmail(auth, currentUser.email);
    showMessage("Password reset link sent to " + currentUser.email + ". Check your inbox and spam folder.");
  } catch (error) {
    console.error("Password reset email failed:", error);
    showMessage("Could not send reset link: " + (error.code || error.message), true);
  } finally {
    resetButton.disabled = false;
  }
});

document.getElementById("signOutButton").addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.replace("index.html");
  } catch (error) {
    showMessage("Sign out failed: " + (error.code || error.message), true);
  }
});
