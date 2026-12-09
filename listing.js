import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
const statusBox = document.getElementById("detailStatus");
const card = document.getElementById("detailCard");
const bookingForm = document.getElementById("bookingForm");
const bookingStatus = document.getElementById("bookingStatus");
const sendBooking = document.getElementById("sendBooking");
let currentListing = null;
let currentUser = null;
function setText(id, value) { document.getElementById(id).textContent = String(value ?? ""); }
onAuthStateChanged(auth, user => { currentUser = user; });
async function loadListing() {
  const listingId = new URLSearchParams(location.search).get("id");
  if (!listingId) { statusBox.textContent = "No listing was selected. Return to FindIt and choose a listing."; return; }
  try {
    const snap = await getDoc(doc(db, "listings", listingId));
    if (!snap.exists() || snap.data().status !== "active") { statusBox.textContent = "This listing is unavailable or has been removed."; return; }
    currentListing = { id: snap.id, ...snap.data() };
    const data = currentListing;
    const type = String(data.type || "Service");
    const unit = type.toLowerCase() === "hotel" ? "/night" : type.toLowerCase() === "taxi" ? "/ride" : type.toLowerCase().includes("rental") ? "/day" : "/month";
    setText("detailType", type);
    setText("detailName", data.name || "FindIt listing");
    setText("detailLocation", data.location || "Location not provided");
    setText("detailPrice", data.price === undefined ? "Contact vendor" : "₹" + data.price + " " + unit);
    setText("detailDescription", data.description || "Contact the vendor for more information.");
    const facilities = Array.isArray(data.facilities) ? data.facilities : [];
    const facilitiesSection = document.getElementById("facilitiesSection");
    const facilitiesHost = document.getElementById("detailFacilities");
    facilitiesHost.innerHTML = "";
    facilities.forEach(name => {
      const badge = document.createElement("span");
      badge.textContent = "✓ " + String(name);
      badge.style.cssText = "padding:8px 12px;border-radius:20px;background:#e8efdc;color:#344331;font-size:14px";
      facilitiesHost.appendChild(badge);
    });
    facilitiesSection.hidden = facilities.length === 0;
    const gallery = document.getElementById("listingGallery");
    const imageUrls = Array.isArray(data.images) ? data.images.slice(0, 5) : [];
    if (imageUrls.length) {
      gallery.innerHTML = "";
      imageUrls.forEach((url, index) => {
        if (typeof url !== "string" || !url.startsWith("https://res.cloudinary.com/")) return;
        const img = document.createElement("img");
        img.src = url;
        img.alt = (data.name || "Listing") + " photo " + (index + 1);
        img.loading = "lazy";
        gallery.appendChild(img);
      });
      gallery.hidden = gallery.children.length === 0;
    }
    setText("vendorName", data.vendorName || "FindIt vendor");
    setText("vendorPhone", data.vendorPhone ? "Phone: " + data.vendorPhone : "Phone number not provided");
    setText("vendorEmail", data.vendorEmail ? "Email: " + data.vendorEmail : "Email not provided");
    const actions = document.getElementById("contactActions");
    if (data.vendorPhone) {
      const phone = String(data.vendorPhone).replace(/[^0-9]/g, "");
      const call = document.createElement("a");
      call.href = "tel:" + phone;
      call.textContent = "Call vendor";
      actions.appendChild(call);
      let whatsappPhone = phone;
      if (whatsappPhone.length === 10) whatsappPhone = "91" + whatsappPhone;
      else if (whatsappPhone.startsWith("0") && whatsappPhone.length === 11) whatsappPhone = "91" + whatsappPhone.slice(1);
      const whatsapp = document.createElement("a");
      whatsapp.className = "secondary";
      whatsapp.href = "https://wa.me/" + whatsappPhone + "?text=" + encodeURIComponent("Hi, I found your listing on FindIt: " + (data.name || "listing") + " — " + location.href);
      whatsapp.target = "_blank";
      whatsapp.rel = "noopener noreferrer";
      whatsapp.textContent = "WhatsApp vendor";
      actions.appendChild(whatsapp);
    }
    if (data.vendorEmail) { const a = document.createElement("a"); a.className = "secondary"; a.href = "mailto:" + String(data.vendorEmail); a.textContent = "Email vendor"; actions.appendChild(a); }
    if (!data.vendorPhone && !data.vendorEmail) actions.textContent = "Contact details are not available for this older listing.";
    card.hidden = false; statusBox.hidden = true;
  } catch (error) { console.error(error); statusBox.textContent = "Could not load this listing. Please refresh and try again."; }
}
bookingForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentListing) return;
  if (!currentUser) {
    bookingStatus.textContent = "Please log in first. Opening login page…";
    setTimeout(() => location.href = "auth.html", 900);
    return;
  }
  if (currentUser.uid === currentListing.vendorUid) {
    bookingStatus.textContent = "You cannot send a booking request for your own listing.";
    return;
  }
  sendBooking.disabled = true;
  bookingStatus.textContent = "Sending your request…";
  try {
    await addDoc(collection(db, "bookings"), {
      listingId: currentListing.id,
      listingName: currentListing.name || "FindIt listing",
      listingType: currentListing.type || "",
      listingLocation: currentListing.location || "",
      listingPrice: Number(currentListing.price || 0),
      vendorUid: currentListing.vendorUid,
      vendorName: currentListing.vendorName || "FindIt vendor",
      vendorPhone: currentListing.vendorPhone || "",
      vendorEmail: currentListing.vendorEmail || "",
      customerUid: currentUser.uid,
      customerName: document.getElementById("bookingName").value.trim(),
      customerPhone: document.getElementById("bookingPhone").value.trim(),
      customerEmail: currentUser.email || "",
      preferredDate: document.getElementById("bookingDate").value,
      message: document.getElementById("bookingMessage").value.trim(),
      status: "pending",
      createdAt: serverTimestamp()
    });
    bookingForm.reset();
    bookingStatus.textContent = "Booking request sent! You can contact the vendor directly as well.";
  } catch (error) {
    console.error(error);
    bookingStatus.textContent = "Could not send request: " + (error.code || error.message) + ". Firestore booking rules may need to be published.";
  } finally { sendBooking.disabled = false; }
});
// Share this listing using the device share sheet, with clipboard fallback.
document.getElementById("shareListingButton").addEventListener("click", async () => {
  const shareStatus = document.getElementById("shareStatus");
  const shareUrl = location.href;
  const shareData = {
    title: currentListing?.name || "FindIt listing",
    text: "Check out this listing on FindIt",
    url: shareUrl
  };
  try {
    if (navigator.share) {
      await navigator.share(shareData);
      shareStatus.textContent = "Share options opened.";
    } else if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(shareUrl);
      shareStatus.textContent = "Listing link copied!";
    } else {
      shareStatus.textContent = "Copy this link: " + shareUrl;
    }
  } catch (error) {
    if (error.name !== "AbortError") shareStatus.textContent = "Could not share. Please copy the page link.";
  }
});

loadListing();