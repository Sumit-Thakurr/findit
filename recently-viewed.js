import { db } from "./firebase.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const host = document.getElementById("recentListings");
const clearButton = document.getElementById("clearRecentBtn");
const escapeHtml = value => String(value ?? "").replace(/[&<>'"]/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
})[character]);

clearButton?.addEventListener("click", () => {
  localStorage.removeItem("findit-recently-viewed");
  host.innerHTML = '<div class="recent-empty">Your recently viewed history has been cleared. <a href="index.html">Explore FindIt</a>.</div>';
  clearButton.disabled = true;
});

async function loadRecentlyViewed() {
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem("findit-recently-viewed") || "[]"); }
  catch { ids = []; }

  if (!Array.isArray(ids) || !ids.length) {
    host.innerHTML = '<div class="recent-empty">You have not viewed any listings yet. <a href="index.html">Explore FindIt</a>.</div>';
    if (clearButton) clearButton.disabled = true;
    return;
  }

  try {
    const snapshot = await getDocs(query(collection(db, "listings"), where("status", "==", "active")));
    const byId = new Map(snapshot.docs.map(item => [item.id, { id: item.id, ...item.data() }]));
    const listings = ids.map(id => byId.get(id)).filter(Boolean);

    if (!listings.length) {
      host.innerHTML = '<div class="recent-empty">No recently viewed active listings are available. <a href="index.html">Explore listings</a>.</div>';
      return;
    }

    host.innerHTML = listings.map(item => {
      const image = Array.isArray(item.images) ? item.images.find(url => typeof url === "string" && url.startsWith("https://res.cloudinary.com/")) : "";
      return `
        <article class="recent-card">
          <a href="listing.html?id=${encodeURIComponent(item.id)}">
            ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.name || "Listing")}" loading="lazy">` : ""}
            <div class="recent-card-body">
              <h3>${escapeHtml(item.name || "Untitled listing")}</h3>
              <p>${escapeHtml(item.type || "Service")} · ${escapeHtml(item.location || "Location not provided")}</p>
              <div class="recent-price">₹${escapeHtml(item.price || "Contact vendor")}</div>
              <p>View listing →</p>
            </div>
          </a>
        </article>`;
    }).join("");
  } catch (error) {
    console.error("Could not load recently viewed listings:", error);
    host.textContent = "Could not load recently viewed listings. Please refresh the page.";
  }
}

loadRecentlyViewed();
