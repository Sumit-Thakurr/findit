import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, collection, getDocs, query, orderBy, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const message = document.getElementById("adminMessage");
const list = document.getElementById("applications");
const logoutButton = document.getElementById("logoutButton");

function say(text) { message.textContent = text; }
function safe(value) { return String(value ?? "—").replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }

async function loadApplications() {
  list.innerHTML = '<p class="empty-admin">Loading vendor applications…</p>';
  try {
    const q = query(collection(db, "vendorApplications"), orderBy("submittedAt", "desc"));
    const snapshot = await getDocs(q);
    if (snapshot.empty) { list.innerHTML = '<p class="empty-admin">No vendor applications received yet.</p>'; return; }
    list.innerHTML = "";
    snapshot.forEach(item => {
      const data = item.data();
      const status = data.status || "pending";
      const card = document.createElement("article");
      card.className = "application-card";
      card.innerHTML = `<h3>${safe(data.businessName)}</h3><span class="status-pill">${safe(status.toUpperCase())}</span>
        <div class="application-meta">
          <p><b>Owner:</b> ${safe(data.ownerName)}</p><p><b>Email:</b> ${safe(data.email)}</p>
          <p><b>Phone:</b> ${safe(data.phone)}</p><p><b>Service:</b> ${safe(data.serviceType)}</p>
          <p><b>Location:</b> ${safe(data.location)}</p></div><p>${safe(data.description)}</p>
        ${status === "pending" ? '<div class="admin-actions"><button class="approve" data-action="approved">Approve vendor</button><button class="reject" data-action="rejected">Reject</button></div>' : ""}`;
      card.querySelectorAll("button[data-action]").forEach(button => button.addEventListener("click", async () => {
        const nextStatus = button.dataset.action;
        if (!confirm("Are you sure you want to " + nextStatus + " this application?")) return;
        button.disabled = true;
        try {
          await updateDoc(doc(db, "vendorApplications", item.id), {status: nextStatus, reviewedAt: serverTimestamp(), reviewedBy: auth.currentUser.uid});
          say("Application " + nextStatus + ".");
          await loadApplications();
        } catch (error) { say("Could not update application: " + (error.code || error.message)); button.disabled = false; }
      }));
      list.appendChild(card);
    });
  } catch (error) {
    list.innerHTML = "";
    say("Could not load applications: " + (error.code || error.message) + ". Check the Firestore rules.");
  }
}

onAuthStateChanged(auth, async user => {
  if (!user) {
    say("Please sign in with the administrator account first.");
    list.innerHTML = '<p class="empty-admin"><a href="auth.html">Go to FindIt login</a>, then return here.</p>';
    logoutButton.hidden = true; return;
  }
  logoutButton.hidden = false;
  say("Verifying administrator permissions…");
  try {
    const adminDoc = await getDoc(doc(db, "admins", user.uid));
    if (!adminDoc.exists() || adminDoc.data().role !== "admin") {
      say("Access denied. This account is not registered as a FindIt administrator."); list.innerHTML = ""; return;
    }
    say("Administrator verified. Vendor applications are shown below.");
    await loadApplications();
  } catch (error) { say("Could not verify admin access: " + (error.code || error.message)); }
});
logoutButton.addEventListener("click", async () => { await signOut(auth); window.location.href = "auth.html"; });
