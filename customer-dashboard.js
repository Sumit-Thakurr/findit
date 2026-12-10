import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { collection, getDocs, query, where, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const statusBox = document.getElementById("customerStatus");
const bookingsHost = document.getElementById("customerBookings");
const bookingStatusFilter = document.getElementById("bookingStatusFilter");

bookingStatusFilter.addEventListener("change", () => {
  const selected = bookingStatusFilter.value;
  bookingsHost.querySelectorAll(".booking-item").forEach(card => {
    card.hidden = selected !== "all" && card.dataset.status !== selected;
  });
  const visible = [...bookingsHost.querySelectorAll(".booking-item")].some(card => !card.hidden);
  let empty = bookingsHost.querySelector(".filter-empty");
  if (!visible && !empty) {
    empty = document.createElement("p");
    empty.className = "filter-empty empty-state";
    empty.textContent = "No bookings found for this status.";
    bookingsHost.appendChild(empty);
  } else if (visible && empty) empty.remove();
});

function readableDate(value) {
  if (!value) return "Not specified";
  if (typeof value === "string") return value;
  if (value.toDate) return value.toDate().toLocaleString();
  return "Not specified";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function whatsappUrl(phone, listingName) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  if (digits.length < 10) return "";
  const message = `Hello, I sent a booking request on FindIt for ${listingName || "your listing"}. I would like to discuss it.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.href = "auth.html";
    return;
  }
  statusBox.textContent = "Signed in as " + (user.email || "FindIt customer");
  bookingsHost.textContent = "Loading your bookings…";
  try {
    const request = query(collection(db, "bookings"), where("customerUid", "==", user.uid));
    const snapshot = await getDocs(request);
    if (snapshot.empty) {
      bookingsHost.innerHTML = '<div class="empty-state">You have not sent any booking requests yet. Explore FindIt and book a service to see it here.</div>';
      return;
    }
    const docs = snapshot.docs.sort((a, b) => {
      const aTime = a.data().createdAt?.toMillis?.() || 0;
      const bTime = b.data().createdAt?.toMillis?.() || 0;
      return bTime - aTime;
    });
    bookingsHost.innerHTML = "";
    for (const item of docs) {
      const booking = item.data();
      const status = ["pending", "accepted", "rejected"].includes(booking.status) ? booking.status : "pending";
      let privateContact = {};
      if (status === "accepted") {
        const contactSnap = await getDoc(doc(db, "bookingContacts", item.id));
        if (contactSnap.exists()) privateContact = contactSnap.data();
      }
      const phone = status === "accepted" ? String(privateContact.vendorPhone || "") : "";
      const email = status === "accepted" ? String(privateContact.vendorEmail || "") : "";
      const phoneLink = phone ? "tel:" + phone.replace(/[^+0-9]/g, "") : "";
      const whatsapp = whatsappUrl(phone, booking.listingName);
      const contactHtml = status === "accepted" && (phone || email)
        ? `<div class="vendor-contact"><strong>Vendor: ${escapeHtml(booking.vendorName || "FindIt vendor")}</strong><div class="contact-actions">${phone ? `<a class="contact-button" href="${escapeHtml(phoneLink)}">Call vendor · ${escapeHtml(phone)}</a>` : ""}${whatsapp ? `<a class="contact-button" style="background:#16834a" href="${escapeHtml(whatsapp)}" target="_blank" rel="noopener noreferrer">WhatsApp vendor</a>` : ""}${email ? `<a class="contact-button secondary" href="mailto:${escapeHtml(email)}">Email vendor</a>` : ""}</div></div>`
        : status === "accepted"
          ? '<p class="muted-contact">Vendor contact details are not available yet. Please contact FindIt support.</p>'
          : '<p class="muted-contact">Vendor contact details will appear after the vendor accepts your booking.</p>';
      const card = document.createElement("article");
      card.className = "booking-item";
      card.dataset.status = status;
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap">
          <h3>${escapeHtml(booking.listingName || "Service booking")}</h3>
          <span class="status-pill status-${status}">${status}</span>
        </div>
        <p><strong>Service:</strong> ${escapeHtml(booking.listingType || "—")}</p>
        <p><strong>Location:</strong> ${escapeHtml(booking.listingLocation || "—")}</p>
        <p><strong>Preferred date:</strong> ${escapeHtml(readableDate(booking.preferredDate))}</p>
        ${String(booking.listingType || "").toLowerCase() === "parking" ? `<p><strong>Number of vehicles:</strong> ${escapeHtml(booking.vehicleCount || "Not specified")}</p><p><strong>Parking duration:</strong> ${escapeHtml(booking.parkingDuration || "Not specified")}</p>` : ""}
        <p><strong>Request sent:</strong> ${escapeHtml(readableDate(booking.createdAt))}</p>
        ${booking.message ? `<p><strong>Your message:</strong> ${escapeHtml(booking.message)}</p>` : ""}
        ${contactHtml}
        ${status === "pending" ? "<p>Your request is waiting for the vendor's response.</p>" : status === "accepted" ? "<p>Your request has been accepted.</p>" : "<p>The vendor declined this request.</p>"}
      `;
      bookingsHost.appendChild(card);
    }
  } catch (error) {
    console.error("Could not load customer bookings:", error);
    bookingsHost.textContent = "Could not load bookings: " + (error.code || error.message);
  }
});
