import { CATALOGUE, FEATURED_PICK_IDS, formatCurrencyInr, getStudioDesignName } from './catalog.js';
import { attachCanvasRotation } from './canvas3d.js';
import {
  buildWhatsAppUrl,
  getIndiaTodayIso,
  syncScheduleFields,
  validatePreferredSlot,
} from './delivery.js';
import { renderCardGrid } from './storefront.js';

const CART_STORAGE_KEY = 'lavish-cart';

function readSessionCart() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(CART_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSessionCart(items) {
  try {
    sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function initBooking({ savedStore, onSavedChange }) {
  const modal = document.getElementById('modal');
  const closeButton = document.getElementById('closeBtn');
  const bookingForm = document.getElementById('booking');
  const previewBox = document.getElementById('preview');
  const magnifyButton = document.getElementById('magnify');
  const saveButton = document.getElementById('save');
  const titleHeading = document.getElementById('titleBox');
  const kindLabel = document.getElementById('kind');
  const descriptionBox = document.getElementById('description');
  const infoBox = document.getElementById('info');
  const orderPinInput = document.getElementById('orderPin');
  const checkPinButton = document.getElementById('checkPin');
  const checkResultOutput = document.getElementById('checkResult');
  const orderModeSelect = document.getElementById('orderMode');
  const eventDayInput = document.getElementById('day');
  const orderDateInput = document.getElementById('orderDate');
  const orderTimeSelect = document.getElementById('orderTime');
  const noteInput = document.getElementById('note');
  const minusButton = document.getElementById('minus');
  const plusButton = document.getElementById('plus');
  const unitsOutput = document.getElementById('units');
  const subtotalLabel = document.getElementById('subtotal');
  const askButton = document.getElementById('ask');
  const feedbackOutput = document.getElementById('feedback');
  const relatedGrid = document.getElementById('related');
  const picksGrid = document.getElementById('picks');
  const bagDialog = document.getElementById('bag');
  const dismissBagButton = document.getElementById('dismiss');
  const cartLinesBox = document.getElementById('lines');
  const cartAmountLabel = document.getElementById('amount');
  const checkoutLink = document.getElementById('checkout');
  const heroPinInput = document.getElementById('pin');
  const heroModeSelect = document.getElementById('mode');
  const heroArrivalInput = document.getElementById('arrival');
  const heroArrivalTimeInput = document.getElementById('arrivalTime');
  const basketButtons = document.querySelectorAll('.basket');

  let selectedProduct;
  let quantity = 1;
  const cart = readSessionCart();

  for (let hour = 6; hour <= 22; hour += 2) {
    const slotValue = `${String(hour).padStart(2, '0')}:00`;
    orderTimeSelect.add(new Option(`${slotValue} – ${hour + 2}:00`, slotValue));
  }

  function updateQuantityDisplay() {
    unitsOutput.textContent = String(quantity);
    minusButton.disabled = quantity === 1;
    plusButton.disabled = quantity === 99;
    subtotalLabel.textContent = selectedProduct.price
      ? `Subtotal ${formatCurrencyInr(quantity * selectedProduct.price)}`
      : 'Price on request';
  }

  function buildEnquiryUrl(items) {
    const summaryLines = items.map((row) => row.text).join('\n');
    return buildWhatsAppUrl(
      `Hello Lavish Garlands, please confirm availability, pricing and delivery for:\n${summaryLines}`
    );
  }

  function refreshCart() {
    writeSessionCart(cart);
    basketButtons.forEach((btn) => {
      btn.hidden = !cart.length;
      btn.textContent = `Cart (${cart.length})`;
    });
    cartLinesBox.replaceChildren();

    cart.forEach((line, index) => {
      const article = document.createElement('article');
      const lineTotal = line.total ? formatCurrencyInr(line.total) : 'Quote required';
      article.textContent = `${line.text} · ${lineTotal}`;

      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.textContent = 'Remove';
      removeButton.addEventListener('click', () => {
        cart.splice(index, 1);
        refreshCart();
      });

      article.append(removeButton);
      cartLinesBox.append(article);
    });

    cartAmountLabel.textContent = cart.length
      ? `Priced items ${formatCurrencyInr(cart.reduce((sum, row) => sum + (row.total || 0), 0))}. Custom pieces, extras, delivery and slots require florist confirmation.`
      : 'Your cart is empty.';

    checkoutLink.hidden = !cart.length;
    checkoutLink.href = buildEnquiryUrl(cart);
  }

  function openProduct(id) {
    const studioIndex = id - 16;
    selectedProduct = CATALOGUE[id] || {
      name: `${getStudioDesignName(studioIndex)} · LG–${101 + studioIndex}`,
      festival: false,
      description:
        'A design reference for a custom arrangement. Request a quote for your preferred colours, flowers and length.',
    };

    const item = selectedProduct;
    const isInitialOpen = !modal.open;

    if (isInitialOpen) {
      bookingForm.reset();
      orderPinInput.value = heroPinInput.value;
      orderModeSelect.value = heroModeSelect.value;
      orderDateInput.value = heroArrivalInput.value;
      orderTimeSelect.querySelectorAll('[data-custom]').forEach((option) => option.remove());
      if (heroArrivalTimeInput.value) {
        const carriedTime = heroArrivalTimeInput.value;
        const customOption = new Option(carriedTime, carriedTime, false, true);
        customOption.dataset.custom = 'true';
        orderTimeSelect.add(customOption);
      }
    }

    eventDayInput.min = getIndiaTodayIso();
    syncScheduleFields(orderModeSelect, orderDateInput, orderTimeSelect);

    titleHeading.textContent = item.name;
    kindLabel.textContent = item.festival ? 'Festival flowers' : 'Wedding collection';
    descriptionBox.textContent = item.description;
    infoBox.textContent = item.price
      ? `${formatCurrencyInr(item.price)} per piece`
      : 'Custom design · Price on request';

    previewBox.classList.remove('zoom');
    magnifyButton.hidden = !item.image;
    saveButton.hidden = Boolean(item.image);

    if (item.image) {
      const img = new Image();
      img.src = item.image;
      img.alt = item.name;
      previewBox.replaceChildren(img);
      magnifyButton.textContent = 'Zoom image';

      const toggleZoom = () => {
        const zoomed = previewBox.classList.toggle('zoom');
        magnifyButton.textContent = zoomed ? 'Show full image' : 'Zoom image';
      };
      img.addEventListener('click', toggleZoom);
      magnifyButton.onclick = toggleZoom;
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 400;
      canvas.tabIndex = 0;
      canvas.setAttribute('aria-label', 'Drag or use arrow keys to rotate');
      previewBox.replaceChildren(canvas);
      attachCanvasRotation(canvas, studioIndex);

      const syncSaveLabel = () => {
        saveButton.textContent = savedStore.has(studioIndex) ? '♥ Saved' : '♡ Save';
      };
      syncSaveLabel();
      saveButton.onclick = () => {
        savedStore.toggle(studioIndex);
        syncSaveLabel();
        onSavedChange();
      };
    }

    quantity = item.festival ? 1 : 2;
    updateQuantityDisplay();
    feedbackOutput.textContent = '';
    checkResultOutput.replaceChildren();

    const matchingCategory = CATALOGUE.map((_, idx) => idx).filter(
      (idx) => idx !== id && CATALOGUE[idx].festival === item.festival
    );
    const relatedIds = [
      ...matchingCategory.filter((idx) => idx >= 4),
      ...matchingCategory.filter((idx) => idx < 4),
    ].slice(0, 4);

    renderCardGrid(relatedGrid, relatedIds, openProduct);
    renderCardGrid(
      picksGrid,
      FEATURED_PICK_IDS.filter((idx) => idx !== id && !relatedIds.includes(idx)).slice(0, 4),
      openProduct
    );

    if (isInitialOpen) {
      modal.showModal();
    }
    modal.scrollTop = 0;
    closeButton.focus({ preventScroll: true });
  }

  function buildBookingLine() {
    if (!bookingForm.reportValidity()) return null;
    const slot = validatePreferredSlot(orderModeSelect, orderDateInput, orderTimeSelect);
    if (!slot) return null;

    if (
      eventDayInput.value &&
      orderModeSelect.value === 'Scheduled' &&
      orderDateInput.value > eventDayInput.value
    ) {
      feedbackOutput.textContent = 'Choose delivery on or before your event date.';
      return null;
    }

    const extras = Array.from(
      bookingForm.querySelectorAll('input:checked'),
      (input) => input.value
    );
    const text = [
      selectedProduct.name,
      `${quantity} piece(s)`,
      `PIN ${orderPinInput.value}`,
      slot,
      eventDayInput.value && `Event ${eventDayInput.value}`,
      extras.length && `Extras: ${extras.join(', ')}`,
      noteInput.value.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      text,
      total: selectedProduct.price ? selectedProduct.price * quantity : null,
    };
  }

  closeButton.addEventListener('click', () => modal.close());

  minusButton.addEventListener('click', () => {
    if (quantity > 1) {
      quantity -= 1;
      updateQuantityDisplay();
    }
  });

  plusButton.addEventListener('click', () => {
    if (quantity < 99) {
      quantity += 1;
      updateQuantityDisplay();
    }
  });

  orderModeSelect.addEventListener('change', () =>
    syncScheduleFields(orderModeSelect, orderDateInput, orderTimeSelect)
  );

  orderPinInput.addEventListener('input', () => checkResultOutput.replaceChildren());

  checkPinButton.addEventListener('click', () => {
    if (!orderPinInput.reportValidity()) return;
    const link = document.createElement('a');
    link.textContent = 'Ask on WhatsApp';
    link.target = '_blank';
    link.rel = 'noopener';
    link.href = buildWhatsAppUrl(
      `Hi, I want to check delivery for ${selectedProduct.name} (PIN code ${orderPinInput.value}).`
    );
    checkResultOutput.replaceChildren(
      `The florist confirms delivery for ${orderPinInput.value}. `,
      link
    );
  });

  askButton.addEventListener('click', () => {
    const row = buildBookingLine();
    if (row) {
      window.open(buildEnquiryUrl([row]), '_blank', 'noopener');
    }
  });

  bookingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const row = buildBookingLine();
    if (!row) return;
    cart.push(row);
    refreshCart();
    bagDialog.showModal();
  });

  basketButtons.forEach((btn) => btn.addEventListener('click', () => bagDialog.showModal()));
  dismissBagButton.addEventListener('click', () => bagDialog.close());

  refreshCart();

  return {
    openProduct,
  };
}
