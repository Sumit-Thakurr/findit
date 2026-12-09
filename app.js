import { auth, db } from "./firebase.js";
import { collection, getDocs, limit, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const tabs = document.querySelectorAll('.tab');
const serviceCopy = {
  pg: { place: 'Where do you want to live?', date: 'Move-in date', guest: 'Residents', placeholder: 'Search a neighbourhood or city', toast: 'Searching for beautiful rooms around' },
  taxi: { place: 'Where should we pick you up?', date: 'When are you leaving?', guest: 'Passengers', placeholder: 'Enter pickup location', toast: 'Finding the nearest ride from' },
  hotel: { place: 'Where do you want to go?', date: 'Check-in date', guest: 'Guests & rooms', placeholder: 'Search city, landmark or hotel', toast: 'Finding stays in' }
};

tabs.forEach(tab => tab.addEventListener('click', () => {
  tabs.forEach(item => item.classList.remove('active'));
  tab.classList.add('active');
  const copy = serviceCopy[tab.dataset.service];
  document.getElementById('placeLabel').textContent = copy.place;
  document.getElementById('dateLabel').textContent = copy.date;
  document.getElementById('guestLabel').textContent = copy.guest;
  document.getElementById('location').placeholder = copy.placeholder;
}));

const toast = document.getElementById('toast');
let publicListings = [];
let visibleListings = [];
document.getElementById('date').min = new Date().toISOString().split('T')[0];
document.getElementById('clearSearchButton').addEventListener('click', () => {
  document.getElementById('searchForm').reset();
  document.getElementById('date').min = new Date().toISOString().split('T')[0];
  renderPublicListings(publicListings);
  toast.textContent = 'Filters cleared. Showing all active listings.';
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
  const matches = publicListings.filter(listing => {
    const type = String(listing.type || '').toLowerCase();
    const categoryMatch = type.includes(service) || (service === 'pg' && type.includes('room'));
    const textMatch = !term || [listing.name, listing.location, listing.description].some(value => String(value || '').toLowerCase().includes(term));
    const price = Number(String(listing.price ?? '').replace(/[^0-9.]/g, ''));
    const hasPrice = Number.isFinite(price) && price > 0;
    const minMatch = minPrice === null || (hasPrice && price >= minPrice);
    const maxMatch = maxPrice === null || (hasPrice && price <= maxPrice);
    return categoryMatch && textMatch && minMatch && maxMatch;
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

const savedListings = JSON.parse(localStorage.getItem('findit-listings') || '[]');
if (savedListings.length) {
  const grid = document.getElementById('listingGrid');
  grid.innerHTML = savedListings.slice(0, 6).map((listing, index) => `
    <article class="listing">
      <div class="photo photo-${['one', 'two', 'three'][index % 3]}"><span class="tag">${listing.type || 'Stay'}</span><button class="heart">♡</button></div>
      <div class="listing-info"><div><h3>${escapeHtml(listing.name || 'Untitled listing')}</h3><p>${escapeHtml(listing.location || 'Location coming soon')}</p></div><strong>₹${escapeHtml(String(listing.price || '—'))}<small>${listing.type === 'Hotel' ? '/night' : listing.type === 'Taxi' ? '/ride' : '/mo'}</small></strong><div class="rating">★ ${escapeHtml(String(listing.rating || 'New'))} <span>(${escapeHtml(String(listing.reviews || 0))} reviews)</span></div></div>
    </article>`).join('');
  grid.querySelectorAll('.heart').forEach(button => button.addEventListener('click', () => {
    button.textContent = button.textContent === '♡' ? '♥' : '♡';
    button.style.color = button.textContent === '♥' ? '#ef6d5b' : '';
  }));
}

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
      typeof url === 'string' && url.startsWith('https://res.cloudinary.com/')
    ) : '';
    const imageMarkup = firstImage
      ? `<img src="${escapeHtml(firstImage)}" alt="${name}" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit">`
      : '';
    const unit = type.toLowerCase() === 'hotel' ? '/night'
      : type.toLowerCase() === 'taxi' ? '/ride'
      : type.toLowerCase().includes('rental') ? '/day' : '/month';
    return `
      <article class="listing">
        <div class="photo photo-${['one', 'two', 'three'][index % 3]}" style="position:relative;overflow:hidden">
          ${imageMarkup}
          <span class="tag" style="z-index:1">${escapeHtml(type)}</span>
          <button type="button" class="heart findit-favorite" data-listing-id="${escapeHtml(String(listing.id))}" aria-label="Save listing" aria-pressed="${getFavoriteIds().includes(listing.id)}" style="position:absolute;right:12px;top:12px;z-index:2">${getFavoriteIds().includes(listing.id) ? '♥' : '♡'}</button>
        </div>
        <a href="listing.html?id=${encodeURIComponent(listing.id)}" style="color:inherit;text-decoration:none">
          <div class="listing-info">
            <div><h3>${name}</h3><p>${location}</p></div>
            <strong>₹${price}<small>${unit}</small></strong>
            <div class="rating">Available on FindIt</div>
            <p>${escapeHtml(String(listing.description || 'Contact the vendor for more details.'))}</p>
          </div>
        </a>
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

// Load approved vendors' active listings from Firestore onto the public homepage.
async function loadPublicListings() {
  const grid = document.getElementById('listingGrid');
  if (!grid) return;

  try {
    const listingsQuery = query(
      collection(db, 'listings'),
      where('status', '==', 'active'),
      limit(30)
    );
    const snapshot = await getDocs(listingsQuery);

    const listings = snapshot.docs
      .map(document => ({ id: document.id, ...document.data() }))
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });

    publicListings = listings;
    renderPublicListings(publicListings);
  } catch (error) {
    console.error('Could not load public listings:', error);
    grid.innerHTML = '<p>Listings are temporarily unavailable. Please try again later.</p>';
  }
}

loadPublicListings();
