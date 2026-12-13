import {
  BOUQUET_COLLECTIONS,
  CATALOGUE,
  FEATURED_PRODUCTS,
  GALLERY_LOOKS,
  HERO_SLIDES,
  STUDIO_STYLES,
  STUDIO_TONES,
  formatCurrencyInr,
  getStudioDesignName,
} from './catalog.js';
import { drawGarland3d } from './canvas3d.js';
import {
  buildWhatsAppUrl,
  formatCurrencyPaise,
  requestDeliveryQuote,
  syncScheduleFields,
  validatePreferredSlot,
} from './delivery.js';

export function renderCardGrid(container, ids, onSelect) {
  container.replaceChildren();
  for (const id of ids) {
    const item = CATALOGUE[id];
    if (!item) continue;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card';

    const image = new Image();
    image.loading = 'lazy';
    image.src = item.image;
    image.alt = item.name;

    const heading = document.createElement('h3');
    heading.textContent = item.name;

    const priceText = document.createTextNode(
      item.price ? `${formatCurrencyInr(item.price)} / piece` : 'Request price'
    );

    button.append(image, heading, priceText);
    button.addEventListener('click', () => onSelect(id));
    container.append(button);
  }
}

export function initStorefront({ onOpenProduct, savedStore }) {
  const paletteSelect = document.getElementById('palette');
  const patternSelect = document.getElementById('pattern');
  const favButton = document.getElementById('fav');
  const countLabel = document.getElementById('count');
  const designsGrid = document.getElementById('designs');
  const showMoreButton = document.getElementById('more');
  const productsGrid = document.getElementById('products');
  const tabsContainer = document.getElementById('tabs');
  const looksGrid = document.getElementById('looks');
  const petalsContainer = document.getElementById('petals');
  const heroEl = document.querySelector('header');
  const sceneEl = document.getElementById('scene');
  const controlsEl = document.getElementById('controls');
  const prevButton = document.getElementById('prevBtn');
  const nextButton = document.getElementById('nextBtn');
  const pauseButton = document.getElementById('pauseBtn');
  const deliveryForm = document.getElementById('deliveryForm');
  const pinInput = document.getElementById('pin');
  const modeSelect = document.getElementById('mode');
  const arrivalInput = document.getElementById('arrival');
  const arrivalTimeInput = document.getElementById('arrivalTime');
  const ratesOutput = document.getElementById('rates');
  const directLink = document.getElementById('direct');
  const floristForm = document.getElementById('floristForm');
  const flowerKindSelect = document.getElementById('flowerKind');
  const flowersInput = document.getElementById('flowers');
  const budgetInput = document.getElementById('budget');
  const venuePinInput = document.getElementById('venuePin');
  const bouquetIdeasGrid = document.getElementById('bouquetIdeas');

  // Populate studio filters
  STUDIO_TONES.forEach((tone) => paletteSelect.add(new Option(tone, tone)));
  STUDIO_STYLES.forEach((style) => patternSelect.add(new Option(style, style)));

  // Render 3D Studio cards
  let designLimit = 8;
  let savedOnly = false;
  let studioObserver = null;

  function renderStudioDesigns() {
    if (studioObserver) {
      studioObserver.disconnect();
      studioObserver = null;
    }
    const savedIds = savedStore.getAll();
    const matchingIds = Array.from(
      { length: 40 },
      (_, idx) => (idx % 8) * 5 + Math.floor(idx / 8)
    ).filter(
      (n) =>
        (!paletteSelect.value || paletteSelect.value === STUDIO_TONES[Math.floor(n / 5)]) &&
        (!patternSelect.value || patternSelect.value === STUDIO_STYLES[n % 5]) &&
        (!savedOnly || savedIds.includes(n))
    );

    countLabel.textContent = `${matchingIds.length} designs`;
    showMoreButton.hidden = matchingIds.length <= designLimit;
    designsGrid.replaceChildren();

    if (!matchingIds.length) {
      designsGrid.textContent = 'No matching designs. Try another filter or save a design first.';
      return;
    }

    const pendingCanvases = [];
    matchingIds.slice(0, designLimit).forEach((n) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card';

      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 400;

      const heading = document.createElement('h3');
      heading.textContent = getStudioDesignName(n);

      const arrow = document.createElement('span');
      arrow.textContent = '↗';

      const subtitle = document.createTextNode(
        `${savedIds.includes(n) ? '♥ ' : ''}LG–${101 + n} · 3D concept`
      );

      button.append(canvas, heading, arrow, subtitle);
      button.addEventListener('click', () => onOpenProduct(16 + n));
      designsGrid.append(button);
      pendingCanvases.push([canvas, n]);
    });

    const paintQueued = () => {
      if (typeof window.IntersectionObserver !== 'function') {
        pendingCanvases.forEach(([c, id]) => drawGarland3d(c, id));
        return;
      }
      studioObserver = new window.IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            studioObserver?.unobserve(entry.target);
            const item = pendingCanvases.find(([c]) => c === entry.target);
            if (item) {
              drawGarland3d(item[0], item[1]);
            }
          });
        },
        { rootMargin: '500px' }
      );
      pendingCanvases.forEach(([c]) => studioObserver.observe(c));
    };

    paintQueued();
  }

  showMoreButton.addEventListener('click', () => {
    designLimit += 8;
    renderStudioDesigns();
  });

  const handleFilterChange = () => {
    designLimit = 8;
    renderStudioDesigns();
  };
  paletteSelect.addEventListener('change', handleFilterChange);
  patternSelect.addEventListener('change', handleFilterChange);

  favButton.addEventListener('click', () => {
    savedOnly = !savedOnly;
    favButton.classList.toggle('active', savedOnly);
    renderStudioDesigns();
  });

  renderStudioDesigns();

  // Render featured products
  FEATURED_PRODUCTS.forEach((product) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card';

    const image = new Image();
    image.loading = 'lazy';
    image.src = product.image;
    image.alt = product.name;

    const heading = document.createElement('h3');
    heading.textContent = product.name;

    const arrow = document.createElement('span');
    arrow.textContent = '↗';

    const price = document.createTextNode(formatCurrencyInr(product.price));

    button.append(image, heading, arrow, price);
    button.addEventListener('click', () => onOpenProduct(product.id));
    productsGrid.append(button);
  });

  // Falling petals using CSSOM instead of innerHTML
  for (let j = 0; j < 10; j += 1) {
    const petal = document.createElement('b');
    petal.style.left = `${j * 9 + 3}%`;
    petal.style.animationDelay = `${-j * 1.37}s`;
    petalsContainer.append(petal);
  }

  // Hero pointer parallax
  heroEl.addEventListener('pointermove', (event) => {
    heroEl.style.setProperty('--x', `${(event.clientX / window.innerWidth - 0.5) * 18}px`);
    heroEl.style.setProperty('--y', `${(event.clientY / window.innerHeight - 0.5) * 16}px`);
  });

  // Occasion edit gallery
  function renderLooks(filterIndex) {
    looksGrid.replaceChildren();
    Array.from(tabsContainer.children).forEach((btn, idx) =>
      btn.classList.toggle('active', idx === filterIndex)
    );

    GALLERY_LOOKS.forEach((look, idx) => {
      if ((filterIndex === 1 && idx >= 8) || (filterIndex === 2 && idx < 8)) {
        return;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card';

      const image = new Image();
      image.loading = 'lazy';
      image.alt = `${look.name} garland pair`;
      image.src = look.image;

      const heading = document.createElement('h3');
      heading.textContent = look.name;

      const meta = document.createElement('small');
      meta.textContent = `${look.festival ? 'Festival' : 'Wedding'} · ${look.code}`;

      const arrow = document.createElement('span');
      arrow.textContent = '↗';

      button.append(image, heading, meta, arrow);
      button.addEventListener('click', () => onOpenProduct(look.id));
      looksGrid.append(button);
    });
  }

  ['All designs', 'Wedding pairs', 'Festivals'].forEach((label, idx) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => renderLooks(idx));
    tabsContainer.append(button);
  });
  renderLooks(0);

  // Hero slideshow
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activeSlideIndex = 0;
  let isPlaying = !reducedMotionQuery.matches;
  let slideTimer;
  let pointerStartX = 0;
  const heroCopy = heroEl.querySelector('article');
  const heroDots = [];

  function scheduleCycle() {
    window.clearInterval(slideTimer);
    if (isPlaying) {
      slideTimer = window.setInterval(() => showSlide(activeSlideIndex + 1), 6500);
    }
    pauseButton.textContent = isPlaying ? 'Ⅱ' : '▷';
    pauseButton.setAttribute('aria-label', isPlaying ? 'Pause slideshow' : 'Play slideshow');
  }

  function showSlide(targetIndex, shouldAnimate = true) {
    activeSlideIndex = (targetIndex + HERO_SLIDES.length) % HERO_SLIDES.length;
    const slide = HERO_SLIDES[activeSlideIndex];

    sceneEl.style.backgroundImage = `url(${slide.image})`;
    if (shouldAnimate && !reducedMotionQuery.matches && typeof sceneEl.animate === 'function') {
      sceneEl.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 600 });
    }

    heroCopy.querySelector('small').textContent = `Hyderabad  /  ${slide.tag}`;
    const heading = heroCopy.querySelector('h1');
    const accent = document.createElement('i');
    accent.textContent = slide.headingLine2;
    heading.replaceChildren(
      document.createTextNode(slide.headingLine1),
      document.createElement('br'),
      accent
    );
    heroCopy.querySelector('p').textContent = slide.summary;

    const ctaLink = heroCopy.querySelector('a');
    ctaLink.textContent = `${slide.ctaLabel} ↓`;
    ctaLink.href = slide.ctaHref;
    ctaLink.onclick = () => renderLooks(slide.lookFilter);

    heroDots.forEach((dot, idx) => dot.classList.toggle('on', idx === activeSlideIndex));
    scheduleCycle();
  }

  HERO_SLIDES.forEach((slide, idx) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'dot';
    dot.setAttribute('aria-label', slide.tag);
    dot.addEventListener('click', () => showSlide(idx));
    heroDots.push(dot);
    controlsEl.insertBefore(dot, nextButton);
  });

  prevButton.addEventListener('click', () => showSlide(activeSlideIndex - 1));
  nextButton.addEventListener('click', () => showSlide(activeSlideIndex + 1));
  pauseButton.addEventListener('click', () => {
    isPlaying = !isPlaying;
    scheduleCycle();
  });

  heroEl.addEventListener('pointerdown', (event) => {
    pointerStartX = event.clientX;
  });
  heroEl.addEventListener('pointerup', (event) => {
    if (Math.abs(event.clientX - pointerStartX) > 45) {
      showSlide(activeSlideIndex + (event.clientX < pointerStartX ? 1 : -1));
    }
  });
  showSlide(0, false);

  // Delivery availability form
  let quoteVersion = 0;

  function resetDeliveryState() {
    quoteVersion += 1;
    syncScheduleFields(modeSelect, arrivalInput, arrivalTimeInput);
    ratesOutput.textContent = '';
    directLink.href = buildWhatsAppUrl('Hello Lavish Garlands, please help me plan a delivery.');
  }

  deliveryForm.addEventListener('input', resetDeliveryState);
  resetDeliveryState();

  deliveryForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const slot = validatePreferredSlot(modeSelect, arrivalInput, arrivalTimeInput);
    if (!slot) return;

    const requestId = ++quoteVersion;
    directLink.href = buildWhatsAppUrl(
      `Please check delivery to PIN ${pinInput.value} for ${slot}. Please confirm the fee and availability.`
    );
    ratesOutput.textContent = 'Checking delivery options…';

    try {
      const data = await requestDeliveryQuote(pinInput.value, slot);
      if (requestId !== quoteVersion) return;

      if (data.serviceable === false) {
        ratesOutput.textContent =
          'Delivery is unavailable for this PIN and time. Try another address or time.';
        return;
      }

      const isSafePaise = (val) => Number.isSafeInteger(val) && val >= 0;
      if (
        !Array.isArray(data.rates) ||
        !data.rates.length ||
        !data.rates.every((row) => isSafePaise(row.paise)) ||
        !isSafePaise(data.discountPaise) ||
        !(Date.parse(data.expiresAt) > Date.now())
      ) {
        throw new Error('Malformed quote payload');
      }

      const average = Math.round(
        data.rates.reduce((sum, row) => sum + row.paise, 0) / data.rates.length
      );
      const total = Math.max(0, average - data.discountPaise);
      if (total !== data.totalPaise) {
        throw new Error('Quote total mismatch');
      }

      ratesOutput.textContent =
        `${data.rates.map((row) => `${row.provider} ${formatCurrencyPaise(row.paise)}`).join(' · ')}\n` +
        `Average ${formatCurrencyPaise(average)} · Discount ${formatCurrencyPaise(Math.min(average, data.discountPaise))} · Delivery ${formatCurrencyPaise(total)}`;

      window.setTimeout(
        () => {
          if (requestId === quoteVersion) {
            ratesOutput.textContent = 'Quote expired. Check delivery again.';
          }
        },
        Date.parse(data.expiresAt) - Date.now()
      );
    } catch {
      if (requestId === quoteVersion) {
        ratesOutput.textContent =
          'A live fee is unavailable. Send your PIN and preferred time to the florist for confirmation.';
      }
    }
  });

  // Custom bouquet enquiry & floral ideas
  floristForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const message = [
      flowerKindSelect.value,
      flowersInput.value.trim(),
      budgetInput.value && `Budget INR ${budgetInput.value}`,
      `PIN ${venuePinInput.value}`,
    ]
      .filter(Boolean)
      .join(', ');
    window.open(
      buildWhatsAppUrl(`Please send availability and a quote for ${message}`),
      '_blank',
      'noopener'
    );
  });

  function updateBouquetIdeas() {
    const ids = BOUQUET_COLLECTIONS[flowerKindSelect.selectedIndex] || BOUQUET_COLLECTIONS[0];
    renderCardGrid(bouquetIdeasGrid, ids, onOpenProduct);
  }

  flowerKindSelect.addEventListener('change', updateBouquetIdeas);
  updateBouquetIdeas();

  return {
    refreshStudioDesigns: renderStudioDesigns,
  };
}
