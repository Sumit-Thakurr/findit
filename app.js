import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { collection, getDocs, limit, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

/* Sticky header becomes softly translucent after scrolling. */
const finditHeader=document.querySelector('.site-header');
const syncFinditHeader=()=>finditHeader?.classList.toggle('is-scrolled',window.scrollY>24);
window.addEventListener('scroll',syncFinditHeader,{passive:true});
syncFinditHeader();

const tabs = document.querySelectorAll('.tab');
const serviceCopy = {
  pg: { place: 'Where do you want to live?', date: 'Move-in date', guest: 'Residents', placeholder: 'Search a neighbourhood or city', toast: 'Searching for beautiful rooms around' },
  taxi: { place: 'Where should we pick you up?', date: 'When are you leaving?', guest: 'Passengers', placeholder: 'Enter pickup location', toast: 'Finding the nearest ride from' },
  hotel: { place: 'Where do you want to go?', date: 'Check-in date', guest: 'Guests & rooms', placeholder: 'Search city, landmark or hotel', toast: 'Finding stays in' },
  local: { place: 'Where do you need a service?', date: 'Preferred service date', guest: 'Service area', placeholder: 'Search town, area or landmark', toast: 'Finding local services in' }
};

function updateSearchFields() {
  const service = document.querySelector('.tab.active')?.dataset.service || 'pg';
  const category = document.getElementById('localCategory')?.value || 'all';
  const isLocal = service === 'local';
  const isParking = isLocal && category === 'Parking';
  const copy = serviceCopy[service];
  document.getElementById('placeLabel').textContent = isParking ? 'Where do you need parking?' : copy.place;
  document.getElementById('dateLabel').textContent = isParking ? 'Parking start date' : copy.date;
  document.getElementById('guestLabel').textContent = copy.guest;
  document.getElementById('location').placeholder = isParking ? 'Enter parking area, town or landmark' : copy.placeholder;
  document.getElementById('localCategoryWrap').hidden = !isLocal;
  document.getElementById('guestField').hidden = isLocal;
  document.getElementById('minPriceField').hidden = isLocal;
  document.getElementById('maxPriceField').hidden = isLocal;
  document.getElementById('parkingVehiclesField').hidden = !isParking;
  document.getElementById('parkingDurationField').hidden = !isParking;
}
tabs.forEach(tab => tab.addEventListener('click', () => {
  tabs.forEach(item => item.classList.remove('active'));
  tab.classList.add('active');
  updateSearchFields();
  if (typeof getListingsForActiveTab === 'function') renderPublicListings(getListingsForActiveTab());
}));
document.getElementById('localCategory')?.addEventListener('change', () => {
  updateSearchFields();
  if (document.querySelector('.tab.active')?.dataset.service === 'local' && typeof getListingsForActiveTab === 'function') {
    renderPublicListings(getListingsForActiveTab());
  }
});
updateSearchFields();

const toast = document.getElementById('toast');
let publicListings = [];
let visibleListings = [];

// Clearly labelled preview content. These are not real vendor offers and cannot be booked.
const demoListings = [
  { id: "demo-hotel-01", name: "Mountain View Comfort Hotel", type: "Hotel", location: "Kangra", price: 2499, description: "Demo preview: comfortable rooms, breakfast area and mountain views.", images: ["https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=85"], isDemo: true },
  { id: "demo-taxi-01", name: "City Ride Taxi Service", type: "Taxi", location: "Kangra", price: 18, description: "Demo preview: local pickup, station transfers and outstation rides.", images: ["https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1200&q=85"], isDemo: true },
  { id: "demo-plumber-01", name: "QuickFix Plumbing", type: "Plumber", location: "Kangra", price: "Contact vendor", description: "Demo preview: tap repairs, leak checks and bathroom plumbing.", images: ["https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=1200&q=85"], isDemo: true },
  { id: "demo-electrician-01", name: "BrightHome Electrician", type: "Electrician", location: "Kangra", price: "Contact vendor", description: "Demo preview: home wiring, switch repairs and light installation.", images: ["https://images.unsplash.com/photo-1621905251918-48416bd8575a?auto=format&fit=crop&w=1200&q=85"], isDemo: true },
  { id: "demo-cleaning-01", name: "FreshNest Home Cleaning", type: "Home Cleaning", location: "Kangra", price: "Contact vendor", description: "Demo preview: kitchen, bathroom and full-home cleaning.", images: ["https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1200&q=85"], isDemo: true }
];

// Keep each tab isolated: PG, Taxi, Hotel, or one Local Services category.
function getListingsForActiveTab(source = publicListings) {
  const service = document.querySelector('.tab.active')?.dataset.service || 'pg';
  const localCategory = (document.getElementById('localCategory')?.value || 'all').toLowerCase();
  const localTypes = ['plumber','electrician','carpenter','home cleaning','painter','car/bike mechanic','packers & movers','salon & beauty','home tutor','ac/ro repair','parking'];
  return source.filter(listing => {
    const type = String(listing.type || '').trim().toLowerCase();
    if (service === 'local') {
      return localTypes.includes(type) && (localCategory === 'all' || type === localCategory);
    }
    if (service === 'pg') return type.includes('pg') || type.includes('room');
    if (service === 'taxi') return type.includes('taxi') || type.includes('cab');
    if (service === 'hotel') return type.includes('hotel');
    return false;
  });
}

document.getElementById('date').min = new Date().toISOString().split('T')[0];
document.getElementById('clearSearchButton').addEventListener('click', () => {
  document.getElementById('searchForm').reset();
  document.getElementById('date').min = new Date().toISOString().split('T')[0];
  updateSearchFields();
  renderPublicListings(getListingsForActiveTab());
  toast.textContent = 'Filters cleared. Showing listings for the selected category.';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3200);
});

document.getElementById('searchForm').addEventListener('submit', event => {
  event.preventDefault();
  const service = document.querySelector('.tab.active').dataset.service;
  const place = document.getElementById('location').value || 'your area';
  const term = place.trim().toLowerCase();
  const minPriceValue = document.getElementById('minPrice').value;
  const maxPriceValue = document.getElementById('maxPrice').value;
  const minPrice = minPriceValue === '' ? null : Number(minPriceValue);
  const maxPrice = maxPriceValue === '' ? null : Number(maxPriceValue);
  const localCategory = document.getElementById('localCategory')?.value || 'all';
  const isLocal = service === 'local';
  const isParking = isLocal && localCategory === 'Parking';
  if (isParking) {
    sessionStorage.setItem('findit-parking-search', JSON.stringify({
      location: place.trim(),
      date: document.getElementById('date').value,
      vehicles: document.getElementById('parkingVehicles').value,
      duration: document.getElementById('parkingDuration').value
    }));
  } else {
    sessionStorage.removeItem('findit-parking-search');
  }
  const matches = getListingsForActiveTab().filter(listing => {
    const textMatch = !term || [listing.name, listing.location, listing.description].some(value => String(value || '').toLowerCase().includes(term));
    const price = Number(String(listing.price ?? '').replace(/[^0-9.]/g, ''));
    const hasPrice = Number.isFinite(price) && price > 0;
    const minMatch = isLocal || minPrice === null || (hasPrice && price >= minPrice);
    const maxMatch = isLocal || maxPrice === null || (hasPrice && price <= maxPrice);
    return textMatch && minMatch && maxMatch;
  });
  renderPublicListings(matches);
  toast.textContent = matches.length ? `Found ${matches.length} matching listing(s).` : 'No matching listings found. Try another location or service.';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3200);
  document.getElementById('listingGrid').scrollIntoView({behavior:'smooth', block:'start'});
});
document.querySelectorAll('.card-link').forEach(link => link.addEventListener('click', e => {
  e.preventDefault();
  const label = link.dataset.pick;
  [...tabs].find(tab => tab.textContent.includes(label)).click();
  document.querySelector('.search-wrap').scrollIntoView({behavior:'smooth', block:'center'});
}));
document.querySelectorAll('.heart').forEach(button => button.addEventListener('click', () => {
  button.textContent = button.textContent === '♡' ? '♥' : '♡';
  button.style.color = button.textContent === '♥' ? '#ef6d5b' : '';
}));

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js'));
}



// Render public listings and search results.
function getFavoriteIds() {
  try { return JSON.parse(localStorage.getItem('findit-favorites') || '[]'); }
  catch { return []; }
}

function renderPublicListings(listings) {
  visibleListings = [...listings];
  const grid = document.getElementById('listingGrid');
  if (!listings.length) {
    grid.innerHTML = '<p>No matching listings found. Try a different service or location.</p>';
    return;
  }
  grid.innerHTML = listings.map((listing, index) => {
    const type = String(listing.type || 'Service');
    const name = escapeHtml(String(listing.name || 'Untitled listing'));
    const location = escapeHtml(String(listing.location || 'Location not provided'));
    const price = escapeHtml(String(listing.price ?? 'Contact vendor'));
    const firstImage = Array.isArray(listing.images) ? listing.images.find(url =>
      typeof url === 'string' && url.startsWith('https://')
    ) : '';
    const imageMarkup = firstImage
      ? `<img src="${escapeHtml(firstImage)}" alt="${name}" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit">`
      : '';
    const unit = type.toLowerCase() === 'hotel' ? '/night'
      : type.toLowerCase() === 'taxi' ? '/ride'
      : type.toLowerCase() === 'parking' ? '/slot'
      : type.toLowerCase().includes('rental') ? '/day'
      : ['plumber','electrician','carpenter','home cleaning','painter','car/bike mechanic','packers & movers','salon & beauty','home tutor','ac/ro repair'].includes(type.toLowerCase()) ? '/service' : '/month';
    const ratingValue = Number(listing.averageRating ?? listing.rating ?? 0);
    const ratingCount = Number(listing.reviewCount ?? listing.ratingCount ?? 0);
    const hasRating = ratingValue > 0 && ratingCount > 0;
    const ratingMarkup = hasRating
      ? `<span class="listing-rating-stars">★</span> ${ratingValue.toFixed(1)} <span class="rating-count">(${ratingCount} reviews)</span>`
      : '<span class="listing-new-dot"></span> New on Findit';
    const description = escapeHtml(String(listing.description || 'View details and contact the provider for more information.'));
    return `
      <article class="listing">
        <div class="photo photo-${['one', 'two', 'three'][index % 3]}" style="position:relative;overflow:hidden">
          ${imageMarkup}
          <span class="tag" style="z-index:1">${escapeHtml(type)}${listing.isDemo ? " · DEMO" : ""}</span>
          <button type="button" class="heart findit-favorite" data-listing-id="${escapeHtml(String(listing.id))}" aria-label="${listing.isDemo ? 'Demo preview only' : 'Save listing'}" aria-pressed="${getFavoriteIds().includes(listing.id)}" ${listing.isDemo ? 'disabled title="Demo preview only"' : ''} style="position:absolute;right:12px;top:12px;z-index:2">${listing.isDemo ? '♡' : (getFavoriteIds().includes(listing.id) ? '♥' : '♡')}</button>
          <span class="photo-caption">${hasRating ? 'Guest favourite' : 'Discover on FindIt'}</span>
        </div>
        ${listing.isDemo ? '<div class="listing-info">' : '<a class="listing-card-link" href="listing.html?id=' + encodeURIComponent(listing.id) + '" style="color:inherit;text-decoration:none"><div class="listing-info">'}
            <div class="listing-main"><h3>${name}</h3><p class="listing-location"><span aria-hidden="true">⌖</span> ${location}</p></div>
            <div class="listing-price"><strong>${price === 'Contact vendor' ? price : '₹' + price}</strong><small>${unit}</small></div>
            <div class="rating">${listing.isDemo ? '<span class="listing-new-dot"></span> Sample preview · not bookable' : ratingMarkup}</div>
            <p class="listing-description">${description}</p>
            <span class="listing-view-link">${listing.isDemo ? 'Demo preview only' : 'View details <b>→</b>'}</span>
          </div>${listing.isDemo ? '' : '</a>'}
      </article>`;
  }).join('');
}

const listingSort = document.getElementById('listingSort');
if (listingSort) {
  listingSort.addEventListener('change', () => {
    const sorted = [...visibleListings];
    const getPrice = item => {
      const value = Number(String(item.price ?? '').replace(/[^0-9.]/g, ''));
      return Number.isFinite(value) && value > 0 ? value : Number.POSITIVE_INFINITY;
    };
    if (listingSort.value === 'price-low') {
      sorted.sort((a, b) => getPrice(a) - getPrice(b));
    } else if (listingSort.value === 'price-high') {
      sorted.sort((a, b) => getPrice(b) - getPrice(a));
    } else {
      sorted.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    }
    renderPublicListings(sorted);
  });
}

const listingGrid = document.getElementById('listingGrid');
if (listingGrid) {
  listingGrid.addEventListener('click', event => {
    const listingLink = event.target.closest('a[href^="listing.html?id="]');
    if (listingLink) {
      const viewedId = new URL(listingLink.href).searchParams.get('id');
      if (viewedId) {
        let viewed = [];
        try { viewed = JSON.parse(localStorage.getItem('findit-recently-viewed') || '[]'); } catch { viewed = []; }
        viewed = [viewedId, ...viewed.filter(id => id !== viewedId)].slice(0, 20);
        localStorage.setItem('findit-recently-viewed', JSON.stringify(viewed));
      }
      return;
    }
    const button = event.target.closest('.findit-favorite');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const id = button.dataset.listingId;
    const favorites = getFavoriteIds();
    const updated = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
    localStorage.setItem('findit-favorites', JSON.stringify(updated));
    button.textContent = updated.includes(id) ? '♥' : '♡';
    button.setAttribute('aria-pressed', String(updated.includes(id)));
    button.style.color = updated.includes(id) ? '#ef6d5b' : '';
  });
}

// Load only approved customer reviews; never invent or hard-code testimonials.
async function loadCustomerReviews() {
  const container = document.getElementById('customerReviewsList');
  if (!container) return;
  try {
    const reviewsQuery = query(
      collection(db, 'reviews'),
      where('status', '==', 'approved'),
      limit(12)
    );
    const snapshot = await getDocs(reviewsQuery);
    const reviews = snapshot.docs
      .map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    const realReviewMarkup = reviews.map(review => {
      const rating = Math.max(1, Math.min(5, Number(review.rating) || 0));
      const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
      const name = escapeHtml(String(review.customerName || 'Findit customer'));
      const service = escapeHtml(String(review.listingName || review.serviceName || 'Findit service'));
      const comment = escapeHtml(String(review.comment || review.text || ''));
      return `<article class="review-card">
        <div class="review-stars" aria-label="${rating} out of 5 stars">${stars}</div>
        <p class="review-comment">${comment || 'Shared their experience with Findit.'}</p>
        <div class="review-author"><span class="review-avatar" aria-hidden="true">${name.charAt(0).toUpperCase()}</span><div><strong>${name}</strong><small>${service}</small></div></div>
      </article>`;
    }).join('');
    const demoReviewMarkup = [
      { name: "Aarav (Sample)", service: "Hotel booking", rating: 5, comment: "Sample feedback for the demo layout. Replace this with a real customer review." },
      { name: "Meera (Sample)", service: "Taxi service", rating: 5, comment: "Sample feedback showing how a verified ride review will appear." },
      { name: "Rohit (Sample)", service: "Local service", rating: 4, comment: "Sample feedback for the Findit customer reviews section." }
    ].map(review => `<article class="review-card"><div class="review-stars">${"★".repeat(review.rating)}${"☆".repeat(5-review.rating)}</div><p class="review-comment">${review.comment}</p><div class="review-author"><span class="review-avatar" aria-hidden="true">${review.name.charAt(0)}</span><div><strong>${review.name}</strong><small>${review.service} · Demo</small></div></div></article>`).join('');
    container.innerHTML = realReviewMarkup + demoReviewMarkup;
  } catch (error) {
    console.warn('Customer reviews are not available yet:', error);
    container.innerHTML = [
      '<article class="review-card"><div class="review-stars">★★★★★</div><p class="review-comment">Sample feedback for the demo layout. Replace this with a real customer review.</p><div class="review-author"><span class="review-avatar">A</span><div><strong>Aarav (Sample)</strong><small>Hotel booking · Demo</small></div></div></article>',
      '<article class="review-card"><div class="review-stars">★★★★★</div><p class="review-comment">Sample feedback showing how a verified ride review will appear.</p><div class="review-author"><span class="review-avatar">M</span><div><strong>Meera (Sample)</strong><small>Taxi service · Demo</small></div></div></article>',
      '<article class="review-card"><div class="review-stars">★★★★☆</div><p class="review-comment">Sample feedback for the Findit customer reviews section.</p><div class="review-author"><span class="review-avatar">R</span><div><strong>Rohit (Sample)</strong><small>Local service · Demo</small></div></div></article>'
    ].join('');
  }
}
loadCustomerReviews();

// Load public listings from Firestore, using available cache and retrying transient first-load failures.
let listingsLoaded = false;
let listingsLoading = false;

// Render demo cards immediately so the page is populated even while Firebase connects.
publicListings = [...demoListings];
renderPublicListings(getListingsForActiveTab());

async function loadPublicListings(retryCount = 0) {
  const grid = document.getElementById('listingGrid');
  if (!grid || listingsLoading || listingsLoaded) return;
  listingsLoading = true;

  if (!publicListings.length) {
    grid.innerHTML = '<p role="status" aria-live="polite">Loading available listings…</p>';
  }

  try {
    const listingsQuery = query(
      collection(db, 'listings'),
      where('status', '==', 'active'),
      limit(30)
    );
    const snapshot = await getDocs(listingsQuery);
    publicListings = snapshot.docs
      .map(document => ({ id: document.id, ...document.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    publicListings = [...publicListings, ...demoListings];

    listingsLoaded = true;
    renderPublicListings(getListingsForActiveTab());
  } catch (error) {
    console.error('Could not load public listings:', error);
    if (retryCount < 6 && navigator.onLine) {
      const delay = [500, 1200, 2500, 4000, 6500, 10000][retryCount];
      grid.innerHTML = '<p role="status" aria-live="polite">Connecting… loading listings.</p>';
      listingsLoading = false;
      window.setTimeout(() => loadPublicListings(retryCount + 1), delay);
      return;
    }
    publicListings = [...demoListings];
    listingsLoaded = true;
    renderPublicListings(getListingsForActiveTab());
    const note = document.createElement('p');
    note.className = 'reviews-empty';
    note.textContent = 'Showing sample demo listings because live listings could not be reached.';
    grid.prepend(note);
  } finally {
    listingsLoading = false;
  }
}

window.addEventListener('online', () => {
  if (!listingsLoaded) loadPublicListings(0);
});
window.addEventListener('pageshow', () => {
  if (!listingsLoaded && navigator.onLine) loadPublicListings(0);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !listingsLoaded && navigator.onLine) {
    loadPublicListings(0);
  }
});

loadPublicListings();


// Mobile navigation: accessible toggle, outside-tap and Escape dismissal.
const mobileMenuToggle = document.getElementById('mobileMenuToggle');
const primaryNavigation = document.getElementById('primaryNavigation');
if (mobileMenuToggle && primaryNavigation) {
  const closeMobileMenu = () => {
    primaryNavigation.classList.remove('is-open');
    mobileMenuToggle.setAttribute('aria-expanded', 'false');
    mobileMenuToggle.setAttribute('aria-label', 'Open navigation menu');
  };
  mobileMenuToggle.addEventListener('click', () => {
    const isOpen = mobileMenuToggle.getAttribute('aria-expanded') === 'true';
    primaryNavigation.classList.toggle('is-open', !isOpen);
    mobileMenuToggle.setAttribute('aria-expanded', String(!isOpen));
    mobileMenuToggle.setAttribute('aria-label', isOpen ? 'Open navigation menu' : 'Close navigation menu');
  });
  primaryNavigation.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMobileMenu));
  document.addEventListener('click', event => {
    if (!primaryNavigation.contains(event.target) && !mobileMenuToggle.contains(event.target)) closeMobileMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeMobileMenu();
      mobileMenuToggle.focus();
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 760) closeMobileMenu();
  });
}


// Show the account shortcut when a customer is signed in.
const accountNavLink = document.getElementById("accountNavLink");
if (accountNavLink) {
  onAuthStateChanged(auth, user => {
    accountNavLink.href = user ? "account.html" : "auth.html";
    accountNavLink.textContent = user ? "My account" : "Login";
    accountNavLink.setAttribute("aria-label", user ? "Open my account" : "Sign in to FindIt");
  });
}

