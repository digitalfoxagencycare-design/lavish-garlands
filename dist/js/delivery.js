import { BRAND } from './catalog.js';

const IST_OFFSET_MS = 19800000;

export function buildWhatsAppUrl(message) {
  return `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export function getIndiaTodayIso() {
  return new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function syncScheduleFields(modeSelect, dateInput, timeInput) {
  const scheduled = modeSelect.value === 'Scheduled';
  dateInput.min = getIndiaTodayIso();

  for (const input of [dateInput, timeInput]) {
    input.required = scheduled;
    input.disabled = !scheduled;
    const wrapper = input.parentElement;
    if (wrapper) {
      wrapper.style.display = scheduled ? 'grid' : 'none';
      wrapper.hidden = !scheduled;
    }
  }
}

export function validatePreferredSlot(modeSelect, dateInput, timeInput) {
  if (modeSelect.value === 'Instant') {
    return 'Instant delivery';
  }
  if (!dateInput.reportValidity() || !timeInput.reportValidity()) {
    return '';
  }
  const timestamp = Date.parse(`${dateInput.value}T${timeInput.value}:00+05:30`);
  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
    timeInput.setCustomValidity('Choose a future arrival time in India.');
    timeInput.reportValidity();
    timeInput.setCustomValidity('');
    return '';
  }
  return `${dateInput.value} at ${timeInput.value} IST`;
}

export function formatCurrencyPaise(paise) {
  return (paise / 100).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
  });
}

export async function requestDeliveryQuote(pin, slot) {
  if (window.location.protocol === 'file:') {
    throw new Error('Quotes require HTTP origin');
  }
  const response = await fetch('/api/delivery/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, slot }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`Delivery quote failed with HTTP ${response.status}`);
  }
  return response.json();
}
