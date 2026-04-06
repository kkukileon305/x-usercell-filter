const filters = {
  hideFollowsMe: false,
  hideNotFollowsMe: false,
  hideFollowedByMe: false,
  hideNotFollowedByMe: false
};

// Load saved filters
chrome.storage.local.get(['xFilters'], (result) => {
  if (result.xFilters) {
    Object.assign(filters, result.xFilters);
  }
  injectUI();
  applyFiltersToAll();
});

function saveFilters() {
  chrome.storage.local.set({ xFilters: filters });
  applyFiltersToAll();
}

function injectUI() {
  // Only inject once
  if (document.getElementById('x-filter-floating-button')) return;

  // Create Floating Button
  const btn = document.createElement('div');
  btn.id = 'x-filter-floating-button';
  btn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
    </svg>
  `;

  // Create Popup
  const popup = document.createElement('div');
  popup.id = 'x-filter-popup';
  popup.innerHTML = `
    <h3>User Filters</h3>
    <label class="x-filter-option">
      <input type="checkbox" id="cb-hideFollowsMe" ${filters.hideFollowsMe ? 'checked' : ''}>
      <span class="x-filter-label">Hide users who follow me</span>
    </label>
    <label class="x-filter-option">
      <input type="checkbox" id="cb-hideNotFollowsMe" ${filters.hideNotFollowsMe ? 'checked' : ''}>
      <span class="x-filter-label">Hide users who don't follow me</span>
    </label>
    <label class="x-filter-option">
      <input type="checkbox" id="cb-hideFollowedByMe" ${filters.hideFollowedByMe ? 'checked' : ''}>
      <span class="x-filter-label">Hide users I follow</span>
    </label>
    <label class="x-filter-option">
      <input type="checkbox" id="cb-hideNotFollowedByMe" ${filters.hideNotFollowedByMe ? 'checked' : ''}>
      <span class="x-filter-label">Hide users I don't follow</span>
    </label>
  `;

  document.body.appendChild(btn);
  document.body.appendChild(popup);

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    popup.classList.toggle('show');
  });

  // Close popup if clicked outside
  document.addEventListener('click', (e) => {
    if (!popup.contains(e.target) && !btn.contains(e.target)) {
      popup.classList.remove('show');
    }
  });

  // Handle checkboxes
  ['hideFollowsMe', 'hideNotFollowsMe', 'hideFollowedByMe', 'hideNotFollowedByMe'].forEach(key => {
    document.getElementById(`cb-${key}`).addEventListener('change', (e) => {
      filters[key] = e.target.checked;
      saveFilters();
    });
  });
}

function applyFiltersToAll() {
  const userCells = document.querySelectorAll('[data-testid="UserCell"]');
  userCells.forEach(cell => applyFiltersToCell(cell));
}

function applyFiltersToCell(cell) {
  // Find the top-most container
  const container = cell.closest('[data-testid="cellInnerDiv"]');
  if (!container) return;

  // Ensure we don't accidentally hide our own UI or something unexpected
  if (container.id === 'x-filter-popup' || container.id === 'x-filter-floating-button') return;

  // Determine user relationships based on X DOM elements
  const followsMe = cell.querySelector('[data-testid="userFollowIndicator"]') !== null;
  const iFollow = cell.querySelector('button[data-testid$="-unfollow"]') !== null;
  const iNotFollow = cell.querySelector('button[data-testid$="-follow"]') !== null;

  // By default, assume visible
  let shouldHide = false;

  if (filters.hideFollowsMe && followsMe) shouldHide = true;
  if (filters.hideNotFollowsMe && !followsMe) shouldHide = true;
  if (filters.hideFollowedByMe && iFollow) shouldHide = true;
  if (filters.hideNotFollowedByMe && iNotFollow) shouldHide = true;

  if (shouldHide) {
    container.style.display = 'none';
  } else {
    // If not hidden by extension, clear the inline display style so X's default css applies
    if (container.style.display === 'none') {
       container.style.display = '';
    }
  }
}

// Optimized MutationObserver with requestAnimationFrame debouncing
let scheduled = false;

const observer = new MutationObserver((mutations) => {
  let shouldUpdateAll = false;
  
  for (const mutation of mutations) {
    if (mutation.type === 'childList') {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.getAttribute && node.getAttribute('data-testid') === 'UserCell') {
            shouldUpdateAll = true;
            break;
          }
          if (node.querySelector && node.querySelector('[data-testid="UserCell"]')) {
            shouldUpdateAll = true;
            break;
          }
        }
      }
    } else if (mutation.type === 'attributes' && mutation.attributeName === 'data-testid') {
      const target = mutation.target;
      if (target.getAttribute && target.getAttribute('data-testid') === 'UserCell') {
        shouldUpdateAll = true;
        break;
      }
      if (target.closest && target.closest('[data-testid="UserCell"]')) {
        shouldUpdateAll = true;
        break;
      }
    }
    
    // Inject UI if body was completely replaced (X sometimes does heavy unmounts)
    if (document.body && !document.getElementById('x-filter-floating-button')) {
      injectUI();
      shouldUpdateAll = true;
    }
    
    if (shouldUpdateAll) break;
  }

  if (shouldUpdateAll && !scheduled) {
    scheduled = true;
    requestAnimationFrame(() => {
      applyFiltersToAll();
      scheduled = false;
    });
  }
});

// Start observing as soon as document body is available
const startObserving = () => {
  if (document.body || document.documentElement) {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-testid']
    });
  } else {
    setTimeout(startObserving, 50);
  }
};

startObserving();
