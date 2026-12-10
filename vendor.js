import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const form = document.getElementById("vendorForm");
const status = document.getElementById("vendorStatus");
const button = document.getElementById("applyButton");
let currentUser = null;
let existingApplication = false;
const phoneInput = document.getElementById("phone");
if (phoneInput && !phoneInput.value) phoneInput.value = localStorage.getItem("findit-vendor-phone") || "";

function showStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "vendor-auth.html";
    return;
  }
  currentUser = user;
  if (!user.emailVerified) { showStatus("Please verify your vendor email before submitting an application."); await signOut(auth); window.location.href = "vendor-auth.html"; return; }
  try {
    const application = await getDoc(doc(db, "vendorApplications", user.uid));
    if (application.exists()) {
      existingApplication = true;
      form.style.display = "none";
      showStatus("Your vendor application status: " + (application.data().status || "pending") + ". You can submit only one application.");
    }
  } catch (error) {
    showStatus("Could not check your application: " + (error.code || error.message), true);
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser || existingApplication) return;
  button.disabled = true;
  showStatus("Submitting your application…");
  try {
    const userProfile = await getDoc(doc(db, "users", currentUser.uid));
    const profileData = userProfile.exists() ? userProfile.data() : {};
    await setDoc(doc(db, "vendorApplications", currentUser.uid), {
      uid: currentUser.uid,
      ownerName: profileData.name || currentUser.displayName || "",
      email: currentUser.email || "",
      businessName: document.getElementById("businessName").value.trim(),
      serviceType: document.getElementById("serviceType").value,
      phone: document.getElementById("phone").value.trim(),
      location: document.getElementById("location").value.trim(),
      description: document.getElementById("description").value.trim(),
      status: "pending",
      submittedAt: serverTimestamp()
    });
    existingApplication = true;
    localStorage.removeItem("findit-vendor-phone");
    form.style.display = "none";
    showStatus("Application submitted successfully! Your status is pending admin review.");
  } catch (error) {
    console.error("Vendor application error:", error);
    showStatus("Could not submit application: " + (error.code || error.message) + ". Check Firestore rules.", true);
  } finally {
    button.disabled = false;
  }
});