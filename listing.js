import { db } from "./firebase.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
const statusBox = document.getElementById("detailStatus");
const card = document.getElementById("detailCard");
function setText(id, value) { document.getElementById(id).textContent = String(value ?? ""); }
async function loadListing() {
  const listingId = new URLSearchParams(location.search).get("id");
  if (!listingId) { statusBox.textContent = "No listing was selected. Return to FindIt and choose a listing."; return; }
  try {
    const snap = await getDoc(doc(db, "listings", listingId));
    if (!snap.exists() || snap.data().status !== "active") { statusBox.textContent = "This listing is unavailable or has been removed."; return; }
    const data = snap.data();
    const type = String(data.type || "Service");
    const unit = type.toLowerCase() === "hotel" ? "/night" : type.toLowerCase() === "taxi" ? "/ride" : type.toLowerCase().includes("rental") ? "/day" : "/month";
    setText("detailType", type);
    setText("detailName", data.name || "FindIt listing");
    setText("detailLocation", data.location || "Location not provided");
    setText("detailPrice", data.price === undefined ? "Contact vendor" : "₹" + data.price + " " + unit);
    setText("detailDescription", data.description || "Contact the vendor for more information.");
    setText("vendorName", data.vendorName || "FindIt vendor");
    setText("vendorPhone", data.vendorPhone ? "Phone: " + data.vendorPhone : "Phone number not provided");
    setText("vendorEmail", data.vendorEmail ? "Email: " + data.vendorEmail : "Email not provided");
    const actions = document.getElementById("contactActions");
    if (data.vendorPhone) { const a = document.createElement("a"); a.href = "tel:" + String(data.vendorPhone).replace(/[^+0-9]/g, ""); a.textContent = "Call vendor"; actions.appendChild(a); }
    if (data.vendorEmail) { const a = document.createElement("a"); a.className = "secondary"; a.href = "mailto:" + String(data.vendorEmail); a.textContent = "Email vendor"; actions.appendChild(a); }
    if (!data.vendorPhone && !data.vendorEmail) actions.textContent = "Contact details are not available for this older listing.";
    card.hidden = false; statusBox.hidden = true;
  } catch (error) { console.error(error); statusBox.textContent = "Could not load this listing. Please refresh and try again."; }
}
loadListing();