import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, collection, addDoc, getDocs, query, where, orderBy, serverTimestamp, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const statusBox = document.getElementById("dashStatus");
const listingSection = document.getElementById("listingSection");
const mySection = document.getElementById("myListingsSection");
const bookingSection = document.getElementById("bookingSection");
const form = document.getElementById("listingForm");
const saveButton = document.getElementById("saveListing");
const photoInput = document.getElementById("listingPhotos");
const photoPreview = document.getElementById("photoPreview");
const photoUploadStatus = document.getElementById("photoUploadStatus");
const CLOUDINARY_CLOUD_NAME = "depg6lz3";
const CLOUDINARY_UPLOAD_PRESET = "findit_listings";
let vendorUser = null;
let approvedVendorDetails = {};
let selectedPhotos = [];

function showStatus(text) { statusBox.textContent = text; }
photoInput.addEventListener("change", () => {
  selectedPhotos = Array.from(photoInput.files || []);
  photoPreview.innerHTML = "";
  photoUploadStatus.textContent = "";
  if (selectedPhotos.length > 5) {
    photoUploadStatus.textContent = "Please select a maximum of 5 photos.";
    photoInput.value = "";
    selectedPhotos = [];
    return;
  }
  for (const file of selectedPhotos) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      photoUploadStatus.textContent = "Only JPG, PNG or WEBP photos up to 5 MB each are allowed.";
      photoInput.value = "";
      selectedPhotos = [];
      photoPreview.innerHTML = "";
      return;
    }
    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    img.alt = "Selected listing photo preview";
    img.style.cssText = "width:100px;height:80px;object-fit:cover;border-radius:8px";
    photoPreview.appendChild(img);
  }
});

async function uploadListingPhotos(files) {
  const urls = [];
  for (let i = 0; i < files.length; i++) {
    photoUploadStatus.textContent = `Uploading photo ${i + 1} of ${files.length}…`;
    const body = new FormData();
    body.append("file", files[i]);
    body.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    body.append("folder", "findit/listings");
    const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
      method: "POST",
      body
    });
    const result = await response.json();
    if (!response.ok || !result.secure_url) {
      throw new Error(result.error?.message || "Photo upload failed. Check your Cloudinary unsigned preset.");
    }
    urls.push(result.secure_url);
  }
  return urls;
}

function escapeHtml(value) { return String(value ?? "").replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }

async function loadMyListings() {
  const host = document.getElementById("myListings");
  try {
    // Filter by vendor first; sort locally to avoid a Firestore composite index.
    const q = query(collection(db, "listings"), where("vendorUid", "==", vendorUser.uid), where("status", "==", "active"));
    const snap = await getDocs(q);
    if (snap.empty) { host.textContent = "You have not published any listings yet."; return; }
    host.innerHTML = "";
    const listingDocs = snap.docs.sort((a, b) => {
      const aTime = a.data().createdAt?.toMillis?.() || 0;
      const bTime = b.data().createdAt?.toMillis?.() || 0;
      return bTime - aTime;
    });
    listingDocs.forEach(item => {
      const data = item.data();
      const card = document.createElement("article");
      card.className = "my-listing-card";
      const link = document.createElement("a");
      link.className = "my-listing-link";
      link.href = "listing.html?id=" + encodeURIComponent(item.id);
      link.setAttribute("aria-label", "Open listing: " + String(data.name || "FindIt listing"));
      link.style.cssText = "display:block;padding:14px;border:1px solid #ddd;border-radius:10px;color:inherit;text-decoration:none;background:#fff;cursor:pointer";
      link.innerHTML = `<b>${escapeHtml(data.name)}</b><p>${escapeHtml(data.type)} · ${escapeHtml(data.location)} · ₹${escapeHtml(data.price)}</p><p>Status: ${escapeHtml(data.status || "active")}</p><span style="color:#1769aa;font-weight:600">View listing →</span>`;
      link.addEventListener("mouseenter", () => link.style.borderColor = "#1769aa");
      link.addEventListener("mouseleave", () => link.style.borderColor = "#ddd");
      card.appendChild(link);
      host.appendChild(card);
    });
  } catch (error) { host.textContent = "Could not load listings: " + (error.code || error.message); }
}

async function loadBookingRequests() {
  const host = document.getElementById("bookingRequests");
  try {
    const q = query(collection(db, "bookings"), where("vendorUid", "==", vendorUser.uid));
    const snap = await getDocs(q);
    if (snap.empty) { host.textContent = "No booking requests yet."; return; }
    host.innerHTML = "";
    const bookingDocs = snap.docs.sort((a, b) => {
      const aTime = a.data().createdAt?.toMillis?.() || 0;
      const bTime = b.data().createdAt?.toMillis?.() || 0;
      return bTime - aTime;
    });
    bookingDocs.forEach(item => {
      const data = item.data();
      const card = document.createElement("article");
      const actions = data.status === "pending"
        ? `<div class="booking-actions"><button class="accept-booking" data-id="${item.id}" data-status="accepted">Accept</button><button class="reject-booking" data-id="${item.id}" data-status="rejected">Reject</button></div>`
        : "";
      card.innerHTML = `<b>${escapeHtml(data.listingName)}</b><p>Customer: ${escapeHtml(data.customerName)}</p><p>Phone: ${escapeHtml(data.customerPhone)}</p><p>Email: ${escapeHtml(data.customerEmail || "Not provided")}</p><p>Preferred date: ${escapeHtml(data.preferredDate)}</p><p>Message: ${escapeHtml(data.message || "—")}</p><p>Request status: <strong>${escapeHtml(data.status)}</strong></p>${actions}`;
      host.appendChild(card);
    });
    host.querySelectorAll("button[data-id]").forEach(button => {
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await updateDoc(doc(db, "bookings", button.dataset.id), {
            status: button.dataset.status,
            reviewedAt: serverTimestamp()
          });
          await loadBookingRequests();
        } catch (error) {
          button.disabled = false;
          showStatus("Could not update booking: " + (error.code || error.message));
        }
      });
    });
  } catch (error) { host.textContent = "Could not load booking requests: " + (error.code || error.message); }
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
    showStatus("Your vendor account is approved. You can now publish listings and manage booking requests.");
    listingSection.hidden = false;
    mySection.hidden = false;
    bookingSection.hidden = false;
    await Promise.all([loadMyListings(), loadBookingRequests()]);
  } catch (error) { showStatus("Could not verify vendor access: " + (error.code || error.message)); }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!vendorUser) return;
  saveButton.disabled = true;
  showStatus("Publishing your listing…");
  try {
    if (selectedPhotos.length > 5) throw new Error("Please select no more than 5 photos.");
    const photoUrls = selectedPhotos.length ? await uploadListingPhotos(selectedPhotos) : [];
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
      facilities: Array.from(form.querySelectorAll('input[name="listingFacilities"]:checked')).map(input => input.value),
      images: photoUrls,
      status: "active",
      createdAt: serverTimestamp()
    });
    form.reset();
    selectedPhotos = [];
    photoPreview.innerHTML = "";
    photoUploadStatus.textContent = "";
    showStatus("Listing published successfully!");
    await loadMyListings();
  } catch (error) { photoUploadStatus.textContent = error.message; showStatus("Could not publish listing: " + (error.code || error.message)); }
  finally { saveButton.disabled = false; }
});
// Booking requests are sorted client-side to avoid a composite Firestore index.
