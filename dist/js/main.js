import { initBooking } from './booking.js';
import { initStorefront } from './storefront.js';

const SAVED_STORAGE_KEY = 'lavish';

function createSavedStore() {
  let ids = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || '[]');
    if (Array.isArray(parsed)) {
      ids = parsed;
    }
  } catch {
    ids = [];
  }

  return {
    getAll: () => ids,
    has: (id) => ids.includes(id),
    toggle: (id) => {
      ids = ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
      try {
        localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(ids));
      } catch {
        // Ignore storage errors in restricted contexts
      }
    },
  };
}

const savedStore = createSavedStore();
let refreshStudio = () => {};

const booking = initBooking({
  savedStore,
  onSavedChange: () => refreshStudio(),
});

const storefront = initStorefront({
  savedStore,
  onOpenProduct: booking.openProduct,
});

refreshStudio = storefront.refreshStudioDesigns;
