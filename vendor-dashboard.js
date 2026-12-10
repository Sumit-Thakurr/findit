import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, collection, addDoc, getDocs, query, where, orderBy, serverTimestamp, updateDoc, setDoc, deleteField } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const statusBox = document.getElementById("dashStatus");
const listingSection = document.getElementById("listingSection");
const mySection = document.getElementById("myListingsSection");
const myListingSearch = document.getElementById("myListingSearch");
const myListingSearchEmpty = document.getElementById("myListingSearchEmpty");
myListingSearch.addEventListener("input", () => filterMyListings());
const bookingSection = document.getElementById("bookingSection");
const performanceSection = document.getElementById("vendorPerformance");
const vendorBookingStatusFilter = document.getElementById("vendorBookingStatusFilter");
vendorBookingStatusFilter.addEventListener("change", () => filterVendorBookings());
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
let editingListingId = null;
let editingListingImages = [];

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

function filterMyListings() {
  const term = myListingSearch.value.trim().toLowerCase();
  const cards = [...document.querySelectorAll("#myListings .my-listing-card")];
  cards.forEach(card => { card.hidden = !card.dataset.search.includes(term); });
  myListingSearchEmpty.hidden = !cards.length || cards.some(card => !card.hidden);
}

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
    for (const item of listingDocs) {
      const data = item.data();
      if ("vendorPhone" in data || "vendorEmail" in data) {
        await updateDoc(doc(db, "listings", item.id), {
          vendorPhone: deleteField(),
          vendorEmail: deleteField()
        });
      }
      const card = document.createElement("article");
      card.className = "my-listing-card";
      card.dataset.search = [data.name, data.type, data.location].join(" ").toLowerCase();
      const link = document.createElement("a");
      link.className = "my-listing-link";
      link.href = "listing.html?id=" + encodeURIComponent(item.id);
      link.setAttribute("aria-label", "Open listing: " + String(data.name || "FindIt listing"));
      link.style.cssText = "display:block;padding:14px;border:1px solid #ddd;border-radius:10px;color:inherit;text-decoration:none;background:#fff;cursor:pointer";
      link.innerHTML = `<b>${escapeHtml(data.name)}</b><p>${escapeHtml(data.type)} · ${escapeHtml(data.location)} · ₹${escapeHtml(data.price)}</p><p>Status: ${escapeHtml(data.status || "active")}</p><span style="color:#1769aa;font-weight:600">View listing →</span>`;
      link.addEventListener("mouseenter", () => link.style.borderColor = "#1769aa");
      link.addEventListener("mouseleave", () => link.style.borderColor = "#ddd");
      card.appendChild(link);
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.textContent = "Edit listing";
      editButton.style.cssText = "margin:10px 0 0 14px;padding:9px 14px;border:0;border-radius:7px;background:#d4ee59;font-weight:700;cursor:pointer";
      editButton.addEventListener("click", () => startEditingListing(item.id));
      card.appendChild(editButton);

      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "Remove listing";
      removeButton.style.cssText = "margin:10px 0 0 8px;padding:9px 14px;border:0;border-radius:7px;background:#f5d6d6;color:#8b1e1e;font-weight:700;cursor:pointer";
      removeButton.addEventListener("click", async () => {
        const confirmed = confirm("Remove this listing from FindIt? Customers will no longer see it. This action can be reversed only by support.");
        if (!confirmed) return;
        removeButton.disabled = true;
        try {
          await updateDoc(doc(db, "listings", item.id), { status: "inactive" });
          showStatus("Listing removed from public view.");
          await loadMyListings();
        } catch (error) {
          removeButton.disabled = false;
          showStatus("Could not remove listing: " + (error.code || error.message));
        }
      });
      card.appendChild(removeButton);
      host.appendChild(card);
    }
    filterMyListings();
  } catch (error) { host.textContent = "Could not load listings: " + (error.code || error.message); }
}

function filterVendorBookings() {
  const selected = vendorBookingStatusFilter.value;
  const cards = [...document.querySelectorAll("#bookingRequests .vendor-booking-item")];
  cards.forEach(card => { card.hidden = selected !== "all" && card.dataset.status !== selected; });
  const visible = cards.some(card => !card.hidden);
  let empty = document.querySelector("#bookingRequests .filter-empty");
  if (!visible && cards.length && !empty) {
    empty = document.createElement("p");
    empty.className = "filter-empty";
    empty.textContent = "No booking requests found for this status.";
    document.getElementById("bookingRequests").appendChild(empty);
  } else if (visible && empty) empty.remove();
}

async function loadBookingRequests() {
  const host = document.getElementById("bookingRequests");
  try {
    const q = query(collection(db, "bookings"), where("vendorUid", "==", vendorUser.uid));
    const snap = await getDocs(q);
    for (const item of snap.docs) {
      const oldData = item.data();
      const hasLegacyContact = "vendorPhone" in oldData || "vendorEmail" in oldData;
      if (!hasLegacyContact) continue;

      // Preserve contact details for bookings that were already accepted
      // before the private bookingContacts collection was introduced.
      if (oldData.status === "accepted") {
        try {
          await setDoc(doc(db, "bookingContacts", item.id), {
            vendorPhone: oldData.vendorPhone || "",
            vendorEmail: oldData.vendorEmail || "",
            vendorName: oldData.vendorName || "FindIt vendor"
          }, { merge: true });
        } catch (migrationError) {
          console.warn("Could not migrate accepted booking contact; keeping legacy fields for now:", item.id, migrationError);
          continue;
        }
      }

      // Remove legacy contact fields only after any accepted contact was safely migrated.
      await updateDoc(doc(db, "bookings", item.id), {
        vendorPhone: deleteField(),
        vendorEmail: deleteField()
      });
    }
    const allBookings = snap.docs.map(item => item.data());
    const counts = { pending: 0, accepted: 0, rejected: 0 };
    let acceptedValue = 0;
    allBookings.forEach(booking => {
      const state = ["pending", "accepted", "rejected"].includes(booking.status) ? booking.status : "pending";
      counts[state]++;
      if (state === "accepted") acceptedValue += Number(booking.listingPrice || 0);
    });
    document.getElementById("vendorTotalBookings").textContent = allBookings.length;
    document.getElementById("vendorPendingBookings").textContent = counts.pending;
    document.getElementById("vendorAcceptedBookings").textContent = counts.accepted;
    document.getElementById("vendorRejectedBookings").textContent = counts.rejected;
    document.getElementById("vendorAcceptedValue").textContent = "₹" + acceptedValue.toLocaleString("en-IN");
    performanceSection.hidden = false;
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
      card.className = "vendor-booking-item";
      card.dataset.status = data.status || "pending";
      const actions = data.status === "pending"
        ? `<div class="booking-actions"><button class="accept-booking" data-id="${item.id}" data-status="accepted">Accept</button><button class="reject-booking" data-id="${item.id}" data-status="rejected">Reject</button></div>`
        : "";
      card.innerHTML = `<b>${escapeHtml(data.listingName)}</b><p>Customer: ${escapeHtml(data.customerName)}</p><p>Phone: ${escapeHtml(data.customerPhone)}</p><p>Email: ${escapeHtml(data.customerEmail || "Not provided")}</p><p>Preferred date: ${escapeHtml(data.preferredDate)}</p>${String(data.listingType || "").toLowerCase() === "parking" ? `<p>Number of vehicles: ${escapeHtml(data.vehicleCount || "Not specified")}</p><p>Parking duration: ${escapeHtml(data.parkingDuration || "Not specified")}</p>` : ""}<p>Message: ${escapeHtml(data.message || "—")}</p><p>Request status: <strong>${escapeHtml(data.status)}</strong></p>${actions}`;
      host.appendChild(card);
    });
    filterVendorBookings();
    host.querySelectorAll("button[data-id]").forEach(button => {
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          const bookingRef = doc(db, "bookings", button.dataset.id);
          const update = {
            status: button.dataset.status,
            reviewedAt: serverTimestamp()
          };
          if (button.dataset.status === "accepted") {
            const application = await getDoc(doc(db, "vendorApplications", vendorUser.uid));
            if (!application.exists() || application.data().status !== "approved") {
              throw new Error("Your approved vendor profile could not be verified.");
            }
            await setDoc(doc(db, "bookingContacts", button.dataset.id), {
              vendorPhone: application.data().phone || "",
              vendorEmail: application.data().email || vendorUser.email || "",
              vendorName: application.data().businessName || "FindIt vendor"
            });
          }
          await updateDoc(bookingRef, update);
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
  if (!user) { showStatus("Please log in with your vendor account. Redirecting…"); setTimeout(() => location.href = "vendor-auth.html", 1200); return; }
  if (!user.emailVerified) { showStatus("Please verify your vendor email first."); await signOut(auth); location.href = "vendor-auth.html"; return; }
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
      vendorName: applicationData.businessName || user.displayName || "FindIt vendor"
    };
    showStatus("Your vendor account is approved. You can now publish listings and manage booking requests.");
    listingSection.hidden = false;
    mySection.hidden = false;
    bookingSection.hidden = false;
    await Promise.all([loadMyListings(), loadBookingRequests()]);
  } catch (error) { showStatus("Could not verify vendor access: " + (error.code || error.message)); }
});

async function startEditingListing(listingId) {
  try {
    const snap = await getDoc(doc(db, "listings", listingId));
    if (!snap.exists() || snap.data().vendorUid !== vendorUser.uid) {
      showStatus("This listing cannot be edited from your account.");
      return;
    }
    const data = snap.data();
    editingListingId = listingId;
    editingListingImages = Array.isArray(data.images) ? data.images : [];
    document.getElementById("listingName").value = data.name || "";
    document.getElementById("listingType").value = data.type || "";
    document.getElementById("listingLocation").value = data.location || "";
    document.getElementById("listingPrice").value = data.price ?? "";
    document.getElementById("listingDescription").value = data.description || "";
    form.querySelectorAll('input[name="listingFacilities"]').forEach(input => {
      input.checked = Array.isArray(data.facilities) && data.facilities.includes(input.value);
    });
    selectedPhotos = [];
    photoInput.value = "";
    photoPreview.innerHTML = "";
    photoUploadStatus.textContent = editingListingImages.length
      ? "Current photos will be kept unless you select replacement photos."
      : "No photos currently saved.";
    document.getElementById("listingFormTitle").textContent = "Edit listing";
    saveButton.textContent = "Save changes";
    document.getElementById("cancelEdit").hidden = false;
    listingSection.scrollIntoView({behavior:"smooth", block:"start"});
    showStatus("Editing listing. Make changes and select Save changes.");
  } catch (error) {
    showStatus("Could not open listing for editing: " + (error.code || error.message));
  }
}

function cancelListingEdit() {
  editingListingId = null;
  editingListingImages = [];
  form.reset();
  selectedPhotos = [];
  photoInput.value = "";
  photoPreview.innerHTML = "";
  photoUploadStatus.textContent = "";
  document.getElementById("listingFormTitle").textContent = "Add a listing";
  saveButton.textContent = "Publish listing";
  document.getElementById("cancelEdit").hidden = true;
  showStatus("Edit cancelled.");
}

document.getElementById("cancelEdit").addEventListener("click", cancelListingEdit);

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!vendorUser) return;
  saveButton.disabled = true;
  showStatus(editingListingId ? "Saving listing changes…" : "Publishing your listing…");
  try {
    if (selectedPhotos.length > 5) throw new Error("Please select no more than 5 photos.");
    const photoUrls = selectedPhotos.length ? await uploadListingPhotos(selectedPhotos) : (editingListingId ? editingListingImages : []);
    const application = await getDoc(doc(db, "vendorApplications", vendorUser.uid));
    if (!application.exists() || application.data().status !== "approved") throw new Error("Your vendor approval is no longer active.");
    const listingData = {
      name: document.getElementById("listingName").value.trim(),
      type: document.getElementById("listingType").value,
      location: document.getElementById("listingLocation").value.trim(),
      price: Number(document.getElementById("listingPrice").value),
      description: document.getElementById("listingDescription").value.trim(),
      facilities: Array.from(form.querySelectorAll('input[name="listingFacilities"]:checked')).map(input => input.value),
      images: photoUrls
    };
    if (editingListingId) {
      await updateDoc(doc(db, "listings", editingListingId), listingData);
      showStatus("Listing updated successfully!");
    } else {
      await addDoc(collection(db, "listings"), {
        vendorUid: vendorUser.uid,
        ...approvedVendorDetails,
        ...listingData,
        status: "active",
        createdAt: serverTimestamp()
      });
      showStatus("Listing published successfully!");
    }
    form.reset();
    selectedPhotos = [];
    editingListingId = null;
    editingListingImages = [];
    photoInput.value = "";
    photoPreview.innerHTML = "";
    photoUploadStatus.textContent = "";
    document.getElementById("listingFormTitle").textContent = "Add a listing";
    saveButton.textContent = "Publish listing";
    document.getElementById("cancelEdit").hidden = true;
    await loadMyListings();
  } catch (error) { photoUploadStatus.textContent = error.message; showStatus("Could not publish listing: " + (error.code || error.message)); }
  finally { saveButton.disabled = false; }
});
// Booking requests are sorted client-side to avoid a composite Firestore index.
