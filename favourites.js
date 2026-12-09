import { db } from "./firebase.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const grid = document.getElementById("favouritesGrid");
function getFavoriteIds() {
  try { return JSON.parse(localStorage.getItem("findit-favorites") || "[]"); }
  catch { return []; }
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" })[ch]);
}
function render(listings) {
  if (!listings.length) {
    grid.innerHTML = '<div class="empty-favourites"><h3>No favourites saved yet</h3><p>Tap the heart on a listing to save it here.</p><a href="index.html">Explore FindIt listings →</a></div>';
    return;
  }
  grid.innerHTML = listings.map(item => {
    const image = Array.isArray(item.images) && item.images[0] && String(item.images[0]).startsWith("https://res.cloudinary.com/")
      ? '<img src="' + escapeHtml(item.images[0]) + '" alt="' + escapeHtml(item.name) + '" loading="lazy">'
      : "";
    return '<article class="favourite-card">' + image + '<div class="favourite-card-body"><p class="eyebrow">' + escapeHtml(item.type) + '</p><h3>' + escapeHtml(item.name || "FindIt listing") + '</h3><p>' + escapeHtml(item.location) + '</p><strong>₹' + escapeHtml(item.price ?? "Contact vendor") + '</strong><div class="favourite-actions"><a href="listing.html?id=' + encodeURIComponent(item.id) + '">View listing</a><button type="button" data-remove="' + escapeHtml(item.id) + '">Remove ♥</button></div></div></article>';
  }).join("");
}
grid.addEventListener("click", event => {
  const button = event.target.closest("[data-remove]");
  if (!button) return;
  const id = button.dataset.remove;
  localStorage.setItem("findit-favorites", JSON.stringify(getFavoriteIds().filter(item => item !== id)));
  loadFavourites();
});
async function loadFavourites() {
  const ids = getFavoriteIds();
  if (!ids.length) { render([]); return; }
  try {
    const snapshot = await getDocs(query(collection(db, "listings"), where("status", "==", "active")));
    const saved = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter(item => ids.includes(item.id));
    render(saved);
  } catch (error) {
    console.error("Could not load favourites:", error);
    grid.innerHTML = "<p>Could not load favourites right now. Please refresh and try again.</p>";
  }
}
loadFavourites();