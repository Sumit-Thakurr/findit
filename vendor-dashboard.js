import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, collection, addDoc, getDocs, query, where, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const statusBox = document.getElementById("dashStatus");
const listingSection = document.getElementById("listingSection");
const mySection = document.getElementById("myListingsSection");
const form = document.getElementById("listingForm");
const saveButton = document.getElementById("saveListing");
let vendorUser = null;
let approvedVendorDetails = {};

function showStatus(text) { statusBox.textContent = text; }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }

async function loadMyListings() {
  const host = document.getElementById("myListings");
  try {
    const q = query(collection(db, "listings"), where("vendorUid", "==", vendorUser.uid), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    if (snap.empty) { host.textContent = "You have not published any listings yet."; return; }
    host.innerHTML = "";
    snap.forEach(item => {
      const data = item.data();
      const card = document.createElement("article");
      card.innerHTML = `<b>${escapeHtml(data.name)}</b><p>${escapeHtml(data.type)} · ${escapeHtml(data.location)} · ₹${escapeHtml(data.price)}</p><p>Status: ${escapeHtml(data.status || "active")}</p>`;
      host.appendChild(card);
    });
  } catch (error) { host.textContent = "Could not load listings: " + (error.code || error.message); }
}

onAuthStateChanged(auth, async user => {
  if (!user) { showStatus("Please log in to continue. Redirecting to login…"); setTimeout(() => location.href = "auth.html", 1200); return; }
  vendorUser = user;
  try {
    const application = await getDoc(doc(db, "vendorApplications", user.uid));
    if (!application.exists()) { showStatus("No vendor application found. Apply to become a vendor first."); return; }
    const applicationData = application.data();
    const applicationStatus = applicationData.status;
    if (applicationStatus !== "approved") {
      showStatus(applicationStatus === "pending" ? "Your application is pending admin review. You can access the dashboard after approval." : "Your vendor application was not approved. Please contact FindIt support.");
      return;
    }
    approvedVendorDetails = {
      vendorName: applicationData.businessName || user.displayName || "FindIt vendor",
      vendorPhone: applicationData.phone || "",
      vendorEmail: applicationData.email || user.email || ""
    };
    showStatus("Your vendor account is approved. You can now publish listings.");
    listingSection.hidden = false;
    mySection.hidden = false;
    await loadMyListings();
  } catch (error) { showStatus("Could not verify vendor access: " + (error.code || error.message)); }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!vendorUser) return;
  saveButton.disabled = true;
  showStatus("Publishing your listing…");
  try {
    const application = await getDoc(doc(db, "vendorApplications", vendorUser.uid));
    if (!application.exists() || application.data().status !== "approved") throw new Error("Your vendor approval is no longer active.");
    await addDoc(collection(db, "listings"), {
      vendorUid: vendorUser.uid,
      ...approvedVendorDetails,
      name: document.getElementById("listingName").value.trim(),
      type: document.getElementById("listingType").value,
      location: document.getElementById("listingLocation").value.trim(),
      price: Number(document.getElementById("listingPrice").value),
      description: document.getElementById("listingDescription").value.trim(),
      status: "active",
      createdAt: serverTimestamp()
    });
    form.reset();
    showStatus("Listing published successfully!");
    await loadMyListings();
  } catch (error) { showStatus("Could not publish listing: " + (error.code || error.message)); }
  finally { saveButton.disabled = false; }
});
