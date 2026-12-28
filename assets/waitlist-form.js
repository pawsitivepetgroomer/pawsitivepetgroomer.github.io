/* Waitlist / booking request form.
   Posts to the Google Apps Script web app (same project as booking,
   reviews, and Ask a Groomer) when a live /exec URL is set. Until then,
   the form opens a pre-filled email to pawsitivepetgroomer@gmail.com.

   Photo uploads are resized on the device and sent only through that
   Apps Script (saved to a Drive folder). They are hidden on the email
   fallback, except in this local draft when previewPhotos is on so the
   photo spot can be reviewed. The mailto fallback cannot attach photos. */
(function () {
  'use strict';

  // Detailed Pet Profile: 3 labeled pet photos + 1 optional rabies record photo.
  var MAX_PHOTOS = 4;
  var MAX_EDGE = 1600;
  var JPEG_QUALITY = 0.85;
  var MAX_ORIGINAL_BYTES = 15 * 1024 * 1024;
  var MAX_DATAURL_CHARS = 2800000;
  // Keep the whole request light: all photos together stay under this many
  // base64 characters (about 4.5 MB), shrinking a little more if needed.
  var MAX_TOTAL_PHOTO_CHARS = 6000000;

  // Photo slots, in the order they are sent. The label is written into the
  // notes so each saved photo can be matched to its spot by its number.
  var PHOTO_SLOTS = [
    { key: 'current', label: 'Current condition of your pet', file: 'current-condition' },
    { key: 'favorite', label: 'Favorite look & haircut', file: 'favorite-look' },
    { key: 'fun', label: 'A fun picture of your pet', file: 'fun-photo' },
    { key: 'rabies', label: 'Rabies record', file: 'rabies-record' }
  ];
  var PHONE = '(801) 577-6782';
  var EMAIL = 'pawsitivepetgroomer@gmail.com';

  var slotPhotos = {}; // key -> { dataUrl: '...', name: 'current-condition-....jpg' }

  function liveScriptUrl(url) {
    return /^https:\/\/script\.google\.com\//.test(url || '');
  }

  function config() {
    var base = window.PPG_CONFIG || {};
    var over = window.PPG_WAITLIST_CONFIG || {};
    var cfg = {
      scriptUrl: '',
      previewPhotos: false,
      phone: PHONE,
      email: EMAIL
    };
    if (base.phone) cfg.phone = base.phone;
    if (base.email) cfg.email = base.email;
    if (liveScriptUrl(base.scriptUrl)) cfg.scriptUrl = base.scriptUrl;
    if (typeof base.previewPhotos === 'boolean') cfg.previewPhotos = base.previewPhotos;
    if (over.phone) cfg.phone = over.phone;
    if (over.email) cfg.email = over.email;
    if (liveScriptUrl(over.scriptUrl)) cfg.scriptUrl = over.scriptUrl;
    if (typeof over.previewPhotos === 'boolean') cfg.previewPhotos = over.previewPhotos;
    return cfg;
  }

  function val(form, name) {
    var field = form.elements[name];
    if (!field) return '';
    if (field.length && field[0] && field[0].type === 'radio') {
      for (var i = 0; i < field.length; i++) if (field[i].checked) return String(field[i].value || '').trim();
      return '';
    }
    return String(field.value || '').trim();
  }

  function flags(form) {
    var nodes = form.querySelectorAll('input[name="flags"]:checked');
    return Array.prototype.map.call(nodes, function (n) { return n.value; });
  }

  function medicalFlags(form) {
    var nodes = form.querySelectorAll('input[name="medicalFlags"]:checked');
    return Array.prototype.map.call(nodes, function (n) { return n.value; });
  }

  function isDropIn(service) {
    return /drop-?in/i.test(service || '');
  }

  // Salon grooming is no longer a waiting list: in-salon grooming is now
  // booking at Pet Perfect Pet Salon in Eagle Mountain and Pleasant Grove.
  function isWaitlistGroom(service) {
    return false;
  }

  // In-salon grooming (also matches the old "Salon Grooming Waitlist" links).
  function isSalonGroom(service) {
    var s = String(service || '').toLowerCase();
    if (/fill-?in|book for your salon/.test(s)) return false;
    return /salon/.test(s);
  }

  var SALON_LOCATIONS = {
    'eagle-mountain': 'Pet Perfect Pet Salon — Eagle Mountain, UT',
    'eaglemountain': 'Pet Perfect Pet Salon — Eagle Mountain, UT',
    'em': 'Pet Perfect Pet Salon — Eagle Mountain, UT',
    'pleasant-grove': 'Pet Perfect Pet Salon — Pleasant Grove, UT',
    'pleasantgrove': 'Pet Perfect Pet Salon — Pleasant Grove, UT',
    'pg': 'Pet Perfect Pet Salon — Pleasant Grove, UT',
    'pet-perfect': 'Either Pet Perfect location / first available',
    'petperfect': 'Either Pet Perfect location / first available',
    'either': 'Either Pet Perfect location / first available',
    'any': 'Either Pet Perfect location / first available'
  };

  // Service asked for in the link, used by Quick Profile (which has no service menu).
  var linkedService = '';

  function salonLocationValue(form) {
    return val(form, isQuick(form) ? 'quickSalonLocation' : 'salonLocation');
  }

  function updateSalonLocationUi(form) {
    var quick = isQuick(form);
    var det = form.querySelector('#salon-location-wrap');
    if (det) det.hidden = quick || !isSalonGroom(val(form, 'service'));
    var q = form.querySelector('#quick-salon-location-wrap');
    if (q) q.hidden = !quick;
    var tag = form.querySelector('#quick-salon-tag');
    if (tag) tag.hidden = !(quick && isSalonGroom(linkedService));
  }

  function isOpenService(service) {
    return /in-home|in-house|ask a groomer|learn to groom/.test(String(service || '').toLowerCase());
  }

  function mark(field, bad) {
    if (!field) return;
    field.classList.toggle('invalid', !!bad);
    field.setAttribute('aria-invalid', bad ? 'true' : 'false');
  }

  function updateServiceUi(form) {
    if (isQuick(form)) {
      var qSubmit = form.querySelector('#book-submit');
      var qStatus = form.querySelector('#form-status');
      if (qSubmit) qSubmit.textContent = 'Send Quick Request';
      if (qStatus && !qStatus.dataset.busy) {
        qStatus.textContent = 'Send your quick request and I\u2019ll be in touch soon. Prefer to talk? Call or text ' + PHONE + '.';
      }
      return;
    }
    var service = val(form, 'service');
    var submit = form.querySelector('#book-submit');
    var status = form.querySelector('#form-status');
    var hint = form.querySelector('#size-hint');
    var eyebrow = document.getElementById('book-eyebrow');
    if (isDropIn(service)) {
      if (submit) submit.textContent = 'Request Drop-In Care';
      if (status && !status.dataset.busy) {
        status.textContent = 'Drop-In Care is now booking. I will get back to you to set up a visit. Prefer to talk? Call or text ' + PHONE + '.';
      }
      if (hint) hint.textContent = 'Drop-In Care is for small dogs, 20 lb and under, and is now booking.';
    } else if (isSalonGroom(service)) {
      if (submit) submit.textContent = 'Request In-Salon Grooming';
      if (status && !status.dataset.busy) {
        status.textContent = 'In-salon grooming is now booking. Pick your preferred salon location, and I will get back to you to confirm your day and time. Prefer to talk? Call or text ' + PHONE + '.';
      }
      if (hint) hint.textContent = 'In-salon grooming is now booking for all breeds and sizes at Pet Perfect Pet Salon in Eagle Mountain and Pleasant Grove.';
    } else if (isOpenService(service)) {
      if (submit) submit.textContent = 'Request a Visit';
      if (status && !status.dataset.busy) {
        status.textContent = 'Now booking. I will get back to you to confirm your day and time. Prefer to talk? Call or text ' + PHONE + '.';
      }
      if (hint) hint.textContent = 'In-home grooming, Drop-In Care, and home lessons are for small dogs, 20 lb and under, and are now booking.';
    } else {
      if (submit) submit.textContent = 'Send Request';
      if (status && !status.dataset.busy) {
        status.textContent = 'Now booking: in-salon grooming, in-home grooming, Drop-In Care, and home lessons. Prefer to talk? Call or text ' + PHONE + '.';
      }
      if (hint) hint.textContent = 'In-salon grooming, in-home grooming, Drop-In Care, and home lessons are now booking.';
    }
    updateSalonLocationUi(form);
  }

  function preselectFromQuery(form) {
    preselectSalon(form);
  }

  function preselectSalon(form) {
    var params = new URLSearchParams(window.location.search || '');
    var wanted = params.get('service') || '';
    var sel = form.elements.service;
    if (!wanted || !sel) return;
    var aliases = {
      'ask a groomer lessons': 'Home Grooming Lessons',
      'learn to groom at home': 'Home Grooming Lessons'
    };
    var alias = aliases[wanted.toLowerCase()];
    if (alias) wanted = alias;
    linkedService = wanted;
    if (isSalonGroom(wanted)) wanted = 'In-Salon Grooming';
    var match = Array.prototype.find.call(sel.options, function (o) {
      return o.value === wanted || o.value.toLowerCase().indexOf(wanted.toLowerCase()) !== -1;
    });
    if (match) sel.value = match.value;
    var loc = (params.get('location') || '').trim().toLowerCase();
    var locLabel = SALON_LOCATIONS[loc] || '';
    if (!locLabel && loc) {
      if (/pleasant/.test(loc)) locLabel = SALON_LOCATIONS['pleasant-grove'];
      else if (/eagle/.test(loc)) locLabel = SALON_LOCATIONS['eagle-mountain'];
      else if (/perfect|either/.test(loc)) locLabel = SALON_LOCATIONS['either'];
    }
    if (locLabel) {
      ['salonLocation', 'quickSalonLocation'].forEach(function (name) {
        form.querySelectorAll('input[name="' + name + '"]').forEach(function (el) {
          if (el.value === locLabel) el.checked = true;
        });
      });
      if (!sel.value && isSalonGroom('salon')) sel.value = 'In-Salon Grooming';
      if (!linkedService) linkedService = 'In-Salon Grooming';
    }
  }

  function isAllowedImage(file) {
    var t = (file.type || '').toLowerCase();
    var n = (file.name || '').toLowerCase();
    if (/^image\/(jpeg|jpg|pjpeg|png|webp|heic|heif)$/.test(t)) return true;
    if (/\.(jpe?g|png|webp|heic|heif)$/.test(n)) return true;
    return false;
  }

  function isHeic(file) {
    var t = (file.type || '').toLowerCase();
    var n = (file.name || '').toLowerCase();
    return t.indexOf('heic') !== -1 || t.indexOf('heif') !== -1 || /\.(heic|heif)$/.test(n);
  }

  function heicError(file) {
    if (isHeic(file)) {
      return new Error('This iPhone photo (HEIC) couldn’t be read in this browser. Please try JPEG, PNG, or WebP, or add the photo in Safari on an iPhone.');
    }
    return new Error('That photo could not be read. Please try a JPEG, PNG, or WebP.');
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        if (typeof createImageBitmap === 'function') {
          createImageBitmap(file).then(resolve).catch(function () { reject(heicError(file)); });
        } else {
          reject(heicError(file));
        }
      };
      img.src = url;
    });
  }

  function encodeJpeg(img, edge, quality) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('That photo could not be read. Please try another.');
    if (w > edge || h > edge) {
      if (w >= h) { h = Math.round(h * edge / w); w = edge; }
      else { w = Math.round(w * edge / h); h = edge; }
    }
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  }

  function compressImage(file, keepDetail) {
    return new Promise(function (resolve, reject) {
      if (!file || !isAllowedImage(file)) {
        reject(new Error('Please choose a JPEG, PNG, WebP, or HEIC photo.'));
        return;
      }
      if (file.size > MAX_ORIGINAL_BYTES) {
        reject(new Error('That photo is larger than 15 MB. Please choose a smaller picture.'));
        return;
      }
      loadImage(file).then(function (img) {
        var attempts = keepDetail ? [
          { edge: 1800, quality: 0.88 },
          { edge: 1800, quality: 0.78 },
          { edge: 1500, quality: 0.7 },
          { edge: 1200, quality: 0.6 }
        ] : [
          { edge: MAX_EDGE, quality: JPEG_QUALITY },
          { edge: MAX_EDGE, quality: 0.72 },
          { edge: 1200, quality: 0.7 },
          { edge: 1200, quality: 0.55 }
        ];
        var dataUrl = '';
        var i;
        for (i = 0; i < attempts.length; i++) {
          dataUrl = encodeJpeg(img, attempts[i].edge, attempts[i].quality);
          if (dataUrl && dataUrl.length <= MAX_DATAURL_CHARS) break;
        }
        if (!dataUrl || dataUrl.indexOf('data:image/jpeg') !== 0) {
          reject(new Error('That photo could not be prepared. Please try another.'));
          return;
        }
        if (dataUrl.length > MAX_DATAURL_CHARS) {
          reject(new Error('A photo was still too large after shrinking. Please try a smaller picture.'));
          return;
        }
        resolve(dataUrl);
      }).catch(function (err) {
        reject(err instanceof Error ? err : heicError(file));
      });
    });
  }

  function slotInfo(key) {
    for (var i = 0; i < PHOTO_SLOTS.length; i++) if (PHOTO_SLOTS[i].key === key) return PHOTO_SLOTS[i];
    return null;
  }

  function renderSlotPreview(key) {
    var box = document.getElementById('preview-' + key);
    var slot = document.querySelector('.photo-slot[data-photo-slot="' + key + '"]');
    var info = slotInfo(key);
    if (!box || !info) return;
    var photo = slotPhotos[key];
    if (slot) slot.classList.toggle('has-photo', !!photo);
    if (!photo) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = '<figure><img src="' + photo.dataUrl + '" alt="' + info.label.replace(/&/g, '&amp;') + ' photo ready to send">' +
      '<button type="button" class="wl-photo-remove" data-slot="' + key + '" aria-label="Remove ' + info.label.replace(/&/g, '&amp;') + ' photo">&times;</button></figure>';
  }

  function clearAllPhotos() {
    slotPhotos = {};
    PHOTO_SLOTS.forEach(function (slot) { renderSlotPreview(slot.key); });
  }

  // Photos in send order (only the slots that have a photo).
  function collectedPhotos(includeRabies) {
    var out = [];
    PHOTO_SLOTS.forEach(function (slot) {
      if (slot.key === 'rabies' && !includeRabies) return;
      if (slotPhotos[slot.key]) out.push({ key: slot.key, label: slot.label, name: slotPhotos[slot.key].name, dataUrl: slotPhotos[slot.key].dataUrl });
    });
    return out.slice(0, MAX_PHOTOS);
  }

  function safeFileBit(text) {
    return String(text || '').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  }

  function bindPhotoSlots(form, status) {
    form.querySelectorAll('input[type="file"][data-photo-slot]').forEach(function (input) {
      var key = input.getAttribute('data-photo-slot');
      var info = slotInfo(key);
      if (!info) return;
      input.addEventListener('change', function () {
        var file = (input.files || [])[0];
        input.value = '';
        if (!file) return;
        compressImage(file, key === 'rabies').then(function (dataUrl) {
          var bit = safeFileBit(file.name);
          slotPhotos[key] = { dataUrl: dataUrl, name: info.file + (bit ? '-' + bit : '') + '.jpg' };
          renderSlotPreview(key);
        }).catch(function (err) {
          status.textContent = err.message || 'That photo could not be added.';
        });
      });
    });
    form.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.wl-photo-remove[data-slot]');
      if (!btn) return;
      var key = btn.getAttribute('data-slot');
      delete slotPhotos[key];
      renderSlotPreview(key);
      var add = form.querySelector('label[for="photo-' + key + '"]');
      if (add) add.focus({ preventScroll: true });
    });
  }

  // If all photos together are large, shrink them a step at a time.
  function fitPhotoBudget(list) {
    var total = list.reduce(function (n, p) { return n + p.dataUrl.length; }, 0);
    if (total <= MAX_TOTAL_PHOTO_CHARS || !list.length) return Promise.resolve(list);
    return Promise.all(list.map(function (p) {
      return new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
          try {
            var smaller = encodeJpeg(img, p.key === 'rabies' ? 1400 : 1100, 0.68);
            resolve({ key: p.key, label: p.label, name: p.name, dataUrl: smaller.length < p.dataUrl.length ? smaller : p.dataUrl });
          } catch (e) { resolve(p); }
        };
        img.onerror = function () { resolve(p); };
        img.src = p.dataUrl;
      });
    }));
  }

  function mailtoBody(payload, photosOmitted) {
    var lines = [
      'Name: ' + payload.name,
      'Phone: ' + payload.phone,
      'Email: ' + payload.email,
      'City: ' + payload.city,
      'Preferred contact: ' + payload.preferredContact,
      'Pet: ' + payload.petName,
      'Breed: ' + payload.breed,
      'Age: ' + payload.age,
      'Weight: ' + payload.weight,
      'Coat: ' + payload.coat,
      'Size: ' + payload.size,
      'Service: ' + payload.service,
      'Preferred salon location: ' + (payload.salonLocation || (isSalonGroom(payload.service) ? 'Not selected' : 'Not applicable')),
      'Preferred day/time: ' + payload.preferred,
      'Needs: ' + (payload.flags || []).join(', '),
      'Medical awareness: ' + (payload.medicalFlags || []).join(', '),
      'Medical awareness details: ' + (payload.medicalNotes || ''),
      'Behaviors / working with your pet: ' + (payload.behaviorNotes || ''),
      'Last health check / vet visit: ' + (payload.lastVetVisit || '') + (payload.lastVetVisitNote ? ' (' + payload.lastVetVisitNote + ')' : ''),
      'Vaccination: ' + payload.vaccination,
      'Profile: ' + (payload.profileMode || ''),
      '',
      'What they are hoping for:',
      payload.lookingFor || '',
      '',
      'Health notes for grooming (advice only — do not diagnose or treat):',
      payload.healthNotes || '',
      '',
      'Other notes:',
      payload.notes || ''
    ];
    if (payload.agreementAccepted === 'Yes' && String(payload.notes || '').indexOf('Grooming Agreement: Accepted') === -1) {
      lines.push('', 'Grooming Agreement: Accepted');
    }
    if (photosOmitted) {
      lines.push('', 'Photos: the client selected photos, but email cannot attach them. Please ask them to text a picture to ' + PHONE + '.');
    }
    return lines.join('\n');
  }

  function postScript(url, payload) {
    return fetch(url, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = {};
        try { data = JSON.parse(text); } catch (e) { data = {}; }
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || 'Something went wrong. Please call or text ' + PHONE + '.');
        }
        return data;
      });
    });
  }

  function isQuick(form) {
    return val(form, 'profileMode') === 'quick';
  }

  function profileOpenMode(form) {
    var mode = val(form, 'profileMode');
    return mode === 'quick' || mode === 'detailed' ? mode : '';
  }

  // Copy dog name and breed between Quick and Detailed so typed text is kept.
  function syncPetBetweenModes(form, from, to) {
    if (!from || !to || from === to) return;
    var pairs = [
      [form.querySelector('#f-quick-dog'), form.querySelector('#f-dog')],
      [form.querySelector('#f-quick-breed'), form.querySelector('#f-breed')]
    ];
    pairs.forEach(function (pair) {
      var quickEl = pair[0], detEl = pair[1];
      if (!quickEl || !detEl) return;
      var src = from === 'quick' ? quickEl : detEl;
      var dst = to === 'quick' ? quickEl : detEl;
      if (String(src.value || '').trim()) dst.value = src.value;
    });
  }

  // Open "quick" or "detailed"; pass '' to collapse the form.
  function setProfileMode(form, mode, photosEnabled) {
    var current = profileOpenMode(form);
    var next = mode === 'quick' || mode === 'detailed' ? mode : '';
    if (current && next && current !== next) syncPetBetweenModes(form, current, next);
    if (next === 'detailed' && current !== 'detailed') wizardStep = 1;
    if (next) hideConfirm();
    var input = form.querySelector('#profile-mode-value');
    if (input) input.value = mode === 'quick' || mode === 'detailed' ? mode : '';
    updateProfileUi(form, photosEnabled);
  }

  function scrollToProfileChoices() {
    var card = document.getElementById('profile-mode');
    if (!card) return;
    var header = document.querySelector('.site-header');
    var offset = (header ? header.getBoundingClientRect().height : 0) + 14;
    var top = card.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  function setDisabledWithin(root, disabled) {
    if (!root) return;
    root.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (disabled) {
        if (el.required) el.dataset.wasRequired = '1';
        el.required = false;
        el.disabled = true;
      } else {
        el.disabled = false;
        if (el.dataset.wasRequired === '1') el.required = true;
      }
    });
  }

  function updateRabiesUi(form) {
    var vax = val(form, 'vaccination');
    var notVax = vax === 'Not vaccinated';
    var reason = form.querySelector('#vax-reason-wrap');
    var info = form.querySelector('#rabies-info');
    if (reason) reason.hidden = !notVax;
    if (info) info.hidden = notVax;
  }

  var wizardStep = 1;
  var WIZARD_STEPS = 4;

  function wizardEnabled(form) {
    return !!form.querySelector('#wizard-progress');
  }

  function scrollToProfileCard() {
    var card = document.getElementById('booking-form') || document.getElementById('profile-mode');
    if (!card) return;
    var header = document.querySelector('.site-header');
    var offset = (header ? header.getBoundingClientRect().height : 0) + 12;
    var top = card.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  function setWizardStep(form, step, scroll) {
    wizardStep = Math.min(WIZARD_STEPS, Math.max(1, step));
    updateWizardUi(form);
    if (scroll) scrollToProfileCard();
  }

  function updateWizardUi(form) {
    if (!wizardEnabled(form)) return;
    var mode = profileOpenMode(form);
    var detailed = mode === 'detailed';
    var progress = form.querySelector('#wizard-progress');
    var nav = form.querySelector('#wizard-nav');
    var back = form.querySelector('#wizard-back');
    var next = form.querySelector('#wizard-next');
    var submit = form.querySelector('#book-submit');
    if (progress) progress.hidden = !detailed;
    if (nav) nav.hidden = !detailed;
    form.querySelectorAll('.wizard-step').forEach(function (el) {
      var step = Number(el.getAttribute('data-step') || '1');
      var show;
      if (detailed) show = step === wizardStep;
      else if (mode === 'quick') show = step === 1;
      else show = false;
      el.hidden = !show;
      if (el.classList.contains('detailed-only')) {
        setDisabledWithin(el, !detailed || !show);
      } else {
        setDisabledWithin(el, !mode || !show);
      }
    });
    var label = form.querySelector('#wizard-step-label');
    if (label) label.textContent = 'Step ' + wizardStep + ' of ' + WIZARD_STEPS;
    var bar = form.querySelector('#wizard-bar');
    if (bar) bar.setAttribute('aria-valuenow', String(wizardStep));
    var fill = form.querySelector('#wizard-bar-fill');
    if (fill) fill.style.width = (wizardStep / WIZARD_STEPS * 100) + '%';
    if (back) back.hidden = !detailed || wizardStep === 1;
    if (next) next.hidden = !detailed || wizardStep === WIZARD_STEPS;
    if (submit) {
      if (!mode) submit.hidden = true;
      else if (detailed) submit.hidden = wizardStep !== WIZARD_STEPS;
      else submit.hidden = false;
    }
  }

  function clearInvalid(form) {
    form.querySelectorAll('.invalid').forEach(function (el) {
      el.classList.remove('invalid');
      el.removeAttribute('aria-invalid');
    });
  }

  function validateStep(form, step) {
    clearInvalid(form);
    var ok = true, first = null;
    function fail(field) {
      mark(field, true);
      ok = false;
      first = first || field;
    }
    var quick = isQuick(form);
    if (step === 1 || quick) {
      var name = val(form, 'name');
      var phone = val(form, 'phone');
      var email = val(form, 'email');
      var cityOnly = val(form, 'city');
      var state = val(form, 'state');
      var contact = val(form, 'preferredContact');
      if (!name) fail(form.elements.name);
      if (phone.replace(/\D/g, '').length < 10) fail(form.elements.phone);
      if (!cityOnly) fail(form.elements.city);
      if (!state) fail(form.querySelector('#f-state'));
      if (quick && !email) fail(form.elements.email);
      if (email && !/^\S+@\S+\.\S+$/.test(email)) fail(form.elements.email);
      if (contact === 'Email' && !/^\S+@\S+\.\S+$/.test(email)) fail(form.elements.email);
    }
    if (quick) {
      if (!val(form, 'quickPetName')) fail(form.querySelector('#f-quick-dog'));
      if (!val(form, 'quickBreed')) fail(form.querySelector('#f-quick-breed'));
    }
    if (!quick && step === 2) {
      if (!(val(form, 'petName') || val(form, 'dog'))) fail(form.querySelector('#f-dog'));
      if (!val(form, 'breed')) fail(form.querySelector('#f-breed'));
      if (!val(form, 'service')) fail(form.elements.service);
    }
    return { ok: ok, first: first };
  }

  function showConfirm(message) {
    var banner = document.getElementById('profile-confirm');
    if (!banner) return;
    banner.textContent = message;
    banner.hidden = false;
  }

  function hideConfirm() {
    var banner = document.getElementById('profile-confirm');
    if (banner) banner.hidden = true;
  }

  function updateProfileUi(form, photosEnabled) {
    var mode = profileOpenMode(form);
    var open = !!mode;
    var quick = mode === 'quick';
    var body = form.querySelector('#profile-body');
    if (body) {
      body.classList.toggle('open', open);
      body.hidden = !open;
      body.setAttribute('aria-hidden', open ? 'false' : 'true');
      setDisabledWithin(body, !open);
    }
    form.querySelectorAll('.profile-choice').forEach(function (btn) {
      var active = open && btn.getAttribute('data-profile') === mode;
      btn.setAttribute('aria-expanded', active ? 'true' : 'false');
      btn.classList.toggle('active', active);
    });
    form.querySelectorAll('.detailed-only').forEach(function (el) {
      el.hidden = quick;
      setDisabledWithin(el, quick || !open);
    });
    form.querySelectorAll('.quick-only').forEach(function (el) {
      el.hidden = !quick;
      setDisabledWithin(el, !quick || !open);
    });
    var emailOpt = form.querySelector('#f-email-opt');
    var email = form.elements.email;
    if (emailOpt) emailOpt.textContent = quick ? '(required)' : '(optional)';
    if (email) email.required = quick;
    var note = form.querySelector('#profile-mode-note');
    if (note && !open) {
      note.textContent = 'Tap either option above to open the form.';
    } else if (note) {
      note.textContent = quick
        ? 'Your name, phone, email, city, state, and your dog\u2019s name and breed.'
        : 'Tell me about you and your pet, and add photos if you can.';
    }
    var rabiesPhoto = form.querySelector('#rabies-photo-wrap');
    var rabiesOr = form.querySelector('#rabies-or');
    if (rabiesPhoto) rabiesPhoto.hidden = !photosEnabled;
    if (rabiesOr) rabiesOr.hidden = !photosEnabled;
    updateRabiesUi(form);
    updateServiceUi(form);
    updateWizardUi(form);
    updateSalonLocationUi(form);
  }

  function formatDate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!m) return value || '';
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
  }

  // Readable summary added to Notes, so every new detail shows in the email
  // and sheet even if the backend only reads the original fields.
  function profileSummary(payload) {
    var parts = ['Profile: ' + payload.profileMode];
    if (payload.profileMode === 'Quick Profile') {
      if (payload.petName) parts.push('Dog: ' + payload.petName);
      if (payload.breed) parts.push('Breed: ' + payload.breed);
      if (payload.quickNote) parts.push('What they need help with: ' + payload.quickNote);
      if (payload.salonLocation) parts.push('Preferred salon location: ' + payload.salonLocation);
      return parts.join(' | ');
    }
    if (payload.size) parts.push('Size: ' + payload.size);
    if (payload.weight) parts.push('Weight: ' + payload.weight);
    if (payload.medicalFlags && payload.medicalFlags.length) parts.push('Medical awareness: ' + payload.medicalFlags.join(', '));
    if (payload.medicalNotes) parts.push('Medical awareness details: ' + payload.medicalNotes);
    if (payload.behaviorNotes) parts.push('Behaviors / working with pet: ' + payload.behaviorNotes);
    if (payload.lastVetVisit || payload.lastVetVisitNote) {
      parts.push('Last health check / vet visit: ' + [payload.lastVetVisit, payload.lastVetVisitNote].filter(Boolean).join(' - '));
    }
    if (payload.vaccination === 'Not vaccinated' && payload.notVaccinatedReason) {
      parts.push('Reason not vaccinated: ' + payload.notVaccinatedReason);
    }
    if (payload.vaccination !== 'Not vaccinated') {
      if (payload.rabiesExpiration) parts.push('Rabies expires: ' + formatDate(payload.rabiesExpiration));
      if (payload.rabiesClinic) parts.push('Rabies clinic / tag #: ' + payload.rabiesClinic);
    }
    if (payload.photoLabels && payload.photoLabels.length) {
      parts.push('Photos sent, in order: ' + payload.photoLabels.map(function (l, i) { return (i + 1) + ') ' + l; }).join('; '));
    }
    if (payload.salonLocation) parts.push('Preferred salon location: ' + payload.salonLocation);
    if (payload.agreementAccepted === 'Yes') parts.push('Grooming Agreement: Accepted');
    return parts.join(' | ');
  }

  // Coat type descriptions shown under the Coat type dropdown.
  var COAT_INFO = {
    'Smooth / Short': ['One short layer lying flat and close to the body.', 'Beagle, Boxer, Frenchie, Pug, Smooth Dachshund.'],
    'Double Coat': ['Soft, thick undercoat under longer guard hairs; sheds seasonally.', 'Husky, Golden Retriever, German Shepherd, Corgi, Pomeranian, Lab.'],
    'Curly / Wavy (Fleece or Wool)': ['Continuous curls or waves that trap loose hair and tangle easily without regular brushing.', 'Poodle, Goldendoodle, Bichon, Maltipoo.'],
    'Long / Silky (Drop Coat)': ['Long, flowing silky or cottony hair that tangles around ears, collar, and armpits.', 'Shih Tzu, Yorkie, Maltese, Havanese.'],
    'Wiry / Coarse (Broken)': ['Crisp, bristly, or scruffy outer texture, often with a beard and eyebrows.', 'Schnauzer, Westie, Border Terrier, Jack Russell.'],
    'Combination / Feathered': ['Shorter coat on the body with longer feathering on the ears, chest, legs, or tail.', 'Cocker Spaniel, Setter, Papillon, Border Collie, Long-haired Dachshund.'],
    'Hairless / Corded / Specialty': ['Little to no hair needing gentle skin care, or corded coats needing specialized care.', 'Chinese Crested, Xolo, Puli.'],
    'Mixed / Not sure': ['Not sure which fits? No worries \u2014 just add a current photo of your pet below and I\u2019ll take a look!', '']
  };

  function esc(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function updateCoatDesc(form) {
    var box = document.getElementById('coat-desc');
    if (!box) return;
    var coat = val(form, 'coat');
    var info = COAT_INFO[coat];
    if (!coat || !info) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.innerHTML = '<strong>' + esc(coat) + '</strong> \u2014 ' + esc(info[0]) +
      (info[1] ? ' <em>Examples: ' + esc(info[1]) + '</em>' : '');
    box.hidden = false;
  }

  function onReady() {
    var form = document.getElementById('booking-form');
    if (!form) return;
    var status = document.getElementById('form-status');
    var cfg = config();
    var photosEnabled = liveScriptUrl(cfg.scriptUrl) || cfg.previewPhotos;
    var wrap = document.getElementById('wl-photos-wrap');
    if (wrap) wrap.hidden = !photosEnabled;

    preselectFromQuery(form);
    updateServiceUi(form);
    var sel = form.elements.service;
    if (sel) sel.addEventListener('change', function () { updateServiceUi(form); updateSalonLocationUi(form); });

    document.querySelectorAll('[data-service]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (sel) {
          var wanted = b.getAttribute('data-service') || '';
          var match = Array.prototype.find.call(sel.options, function (o) {
            return o.value === wanted || o.value.toLowerCase().indexOf(wanted.toLowerCase()) !== -1;
          });
          if (match) sel.value = match.value;
          sel.classList.remove('invalid');
          updateServiceUi(form);
        }
        if (profileOpenMode(form) !== 'detailed') {
          setProfileMode(form, 'detailed', photosEnabled);
        }
        setTimeout(function () {
          var n = document.getElementById('f-name');
          if (n) n.focus({ preventScroll: true });
        }, 600);
      });
    });

    if (photosEnabled) bindPhotoSlots(form, status);

    var nextBtn = form.querySelector('#wizard-next');
    var backBtn = form.querySelector('#wizard-back');
    if (nextBtn) nextBtn.addEventListener('click', function () {
      var result = validateStep(form, wizardStep);
      var statusEl = document.getElementById('form-status');
      if (!result.ok) {
        if (statusEl) statusEl.textContent = 'Please fill in the highlighted fields.';
        if (result.first) result.first.focus();
        return;
      }
      setWizardStep(form, wizardStep + 1, true);
    });
    if (backBtn) backBtn.addEventListener('click', function () {
      setWizardStep(form, wizardStep - 1, true);
    });

    form.querySelectorAll('.profile-choice').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var want = btn.getAttribute('data-profile');
        var current = profileOpenMode(form);
        setProfileMode(form, current === want ? '' : want, photosEnabled);
      });
    });

    // /profile/?mode=quick opens Quick Profile.
    // /profile/?mode=detailed or ?service=... opens Tell Me About Your Pet, step 1.
    var params = new URLSearchParams(window.location.search || '');
    var wantedMode = (params.get('mode') || '').toLowerCase();
    if (wantedMode === 'quick') {
      setProfileMode(form, 'quick', photosEnabled);
    } else if (wantedMode === 'detailed' || params.get('service')) {
      setProfileMode(form, 'detailed', photosEnabled);
    }
    var waitlistNote = (params.get('note') || '').trim();
    if (!waitlistNote && (params.get('waitlist') || '').toLowerCase() === 'tn') {
      waitlistNote = 'Crossville, TN Waitlist';
    }
    if (waitlistNote) {
      var noteField = form.querySelector('#f-quick-note');
      if (noteField && !noteField.value) noteField.value = waitlistNote.slice(0, 180);
    }

    // "Book" links land on the "Choose how to start" card.
    document.querySelectorAll('a[href="#book"], a[href="/#book"]').forEach(function (a) {
      a.addEventListener('click', function () {
        setTimeout(scrollToProfileChoices, 60);
      });
    });
    if (window.location.hash === '#book') {
      setTimeout(scrollToProfileChoices, 400);
    }
    var vaxSel = form.elements.vaccination;
    if (vaxSel) vaxSel.addEventListener('change', function () { updateRabiesUi(form); });
    var coatSel = form.elements.coat;
    if (coatSel) coatSel.addEventListener('change', function () { updateCoatDesc(form); });
    updateCoatDesc(form);
    updateProfileUi(form, photosEnabled);
    updateSalonLocationUi(form);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      status.dataset.busy = '';
      delete status.dataset.busy;

      if (!profileOpenMode(form)) {
        status.textContent = 'Tap Quick Profile or Tell Me About Your Pet to open the form.';
        return;
      }

      if (val(form, 'website')) {
        status.textContent = 'Thanks! I will be in touch.';
        return;
      }

      var ok = true, first = null;
      function fail(field) {
        mark(field, true);
        ok = false;
        first = first || field;
      }

      form.querySelectorAll('.invalid').forEach(function (el) {
        el.classList.remove('invalid');
        el.removeAttribute('aria-invalid');
      });

      var name = val(form, 'name');
      var phone = val(form, 'phone');
      var email = val(form, 'email');
      var cityOnly = val(form, 'city');
      var state = val(form, 'state');
      var city = cityOnly && state ? (cityOnly + ', ' + state) : (cityOnly || state);
      var contact = val(form, 'preferredContact');
      var quick = isQuick(form);
      var petName = quick ? val(form, 'quickPetName') : (val(form, 'petName') || val(form, 'dog'));
      var breed = quick ? val(form, 'quickBreed') : val(form, 'breed');
      var service = quick ? (isSalonGroom(linkedService) ? 'In-Salon Grooming' : '') : val(form, 'service');
      var salonLocation = (quick || isSalonGroom(service)) ? salonLocationValue(form) : '';

      if (!name) fail(form.elements.name);
      if (phone.replace(/\D/g, '').length < 10) fail(form.elements.phone);
      if (!cityOnly) fail(form.elements.city);
      if (!state) fail(form.querySelector('#f-state'));
      if (quick) {
        if (!petName) fail(form.querySelector('#f-quick-dog'));
        if (!breed) fail(form.querySelector('#f-quick-breed'));
      } else {
        if (!petName) fail(form.elements.petName || form.elements.dog);
        if (!breed) fail(form.elements.breed);
        if (!service) fail(form.elements.service);
      }
      if (quick && !email) fail(form.elements.email);
      if (email && !/^\S+@\S+\.\S+$/.test(email)) fail(form.elements.email);
      if (contact === 'Email' && !/^\S+@\S+\.\S+$/.test(email)) fail(form.elements.email);

      var agreement = form.querySelector('#f-agreement');
      var agreementError = form.querySelector('#agreement-error');
      var needsAgreement = !quick && !!agreement;
      if (needsAgreement && !agreement.checked) {
        mark(agreement, true);
        ok = false;
        first = first || agreement;
        if (agreementError) agreementError.hidden = false;
      } else if (agreementError) {
        agreementError.hidden = true;
      }

      if (!ok) {
        status.textContent = 'Please fill in the highlighted fields.';
        if (wizardEnabled(form) && !quick && first) {
          var host = first.closest('[data-step]');
          if (host) setWizardStep(form, Number(host.getAttribute('data-step') || '1'), true);
        }
        if (needsAgreement && agreement && !agreement.checked && first === agreement) {
          status.textContent = 'Please check the box to agree to the care & cancellation policies before sending.';
        } else {
          status.textContent = 'Please fill in the highlighted fields.';
        }
        if (first) first.focus();
        return;
      }

      var vaccination = quick ? '' : val(form, 'vaccination');
      var notVax = vaccination === 'Not vaccinated';
      var canSendPhotos = !quick && photosEnabled;
      var rabiesShown = canSendPhotos && !notVax;
      var chosen = canSendPhotos ? collectedPhotos(rabiesShown) : [];

      var payload = {
        type: isDropIn(service) ? 'drop-in' : (isWaitlistGroom(service) ? 'waitlist' : 'lead'),
        source: quick ? 'Website quick profile form' : (isWaitlistGroom(service) ? 'Website waitlist form' : 'Website booking request form'),
        profileMode: quick ? 'Quick Profile' : 'Detailed Pet Profile',
        name: name,
        phone: phone,
        email: email,
        city: city,
        state: state,
        preferredContact: contact,
        petName: petName,
        breed: breed,
        age: quick ? '' : val(form, 'age'),
        weight: quick ? '' : val(form, 'weight'),
        coat: quick ? '' : val(form, 'coat'),
        size: quick ? '' : val(form, 'size'),
        service: quick ? (service || 'Quick Profile inquiry') : service,
        serviceText: quick ? (service || 'Quick Profile inquiry') : service,
        salonLocation: salonLocation,
        preferred: quick ? '' : val(form, 'preferred'),
        flags: quick ? [] : flags(form),
        medicalFlags: quick ? [] : medicalFlags(form),
        medicalNotes: quick ? '' : val(form, 'medicalNotes'),
        behaviorNotes: quick ? '' : val(form, 'behaviorNotes'),
        lastVetVisit: quick ? '' : val(form, 'lastVetVisit'),
        lastVetVisitNote: quick ? '' : val(form, 'lastVetVisitNote'),
        lookingFor: quick ? '' : val(form, 'lookingFor'),
        healthNotes: quick ? '' : val(form, 'healthNotes'),
        vaccination: vaccination,
        notVaccinatedReason: (!quick && notVax) ? val(form, 'notVaccinatedReason') : '',
        rabiesExpiration: (!quick && !notVax) ? val(form, 'rabiesExpiration') : '',
        rabiesClinic: (!quick && !notVax) ? val(form, 'rabiesClinic') : '',
        quickNote: quick ? val(form, 'quickNote') : '',
        notes: quick ? '' : val(form, 'notes'),
        agreementAccepted: (!quick && agreement && agreement.checked) ? 'Yes' : '',
        photoLabels: [],
        photoNames: [],
        photos: []
      };

      function finishPayload(list) {
        payload.photoLabels = list.map(function (p) { return p.label; });
        payload.photoNames = list.map(function (p) { return p.name; });
        // Plain data-URL strings, the format the Apps Script photo saver reads.
        payload.photos = liveScriptUrl(cfg.scriptUrl) ? list.map(function (p) { return p.dataUrl; }) : [];
        var summary = profileSummary(payload);
        payload.notes = payload.notes ? (payload.notes + '\n\n' + summary) : summary;
        if (quick) payload.lookingFor = payload.quickNote;
        sendPayload(payload, list.length);
      }

      function sendPayload(payload, photoCount) {
      if (liveScriptUrl(cfg.scriptUrl)) {
        status.dataset.busy = '1';
        status.textContent = 'Sending your request…';
        var submit = form.querySelector('#book-submit');
        if (submit) submit.disabled = true;
        postScript(cfg.scriptUrl, payload).then(function (data) {
          var ref = data && data.ref ? ' Your reference is ' + data.ref + '.' : '';
          if (isDropIn(service)) {
            status.textContent = 'Thanks! I got your Drop-In Care request and will be in touch to set up a visit.' + ref + ' You can also call or text ' + PHONE + '.';
          } else if (isSalonGroom(service)) {
            status.textContent = 'Thanks! I got your in-salon grooming request and will get back to you to confirm your day, time, and location.' + ref + ' You can also call or text ' + PHONE + '.';
          } else {
            status.textContent = 'Thanks! I got your request and will get back to you soon.' + ref + ' You can also call or text ' + PHONE + '.';
          }
          var thanks = status.textContent;
          form.reset();
          var modeInput = form.querySelector('#profile-mode-value');
          if (modeInput) {
            modeInput.value = '';
            modeInput.setAttribute('value', '');
            modeInput.defaultValue = '';
          }
          wizardStep = 1;
          updateCoatDesc(form);
          clearAllPhotos();
          updateProfileUi(form, photosEnabled);
          showConfirm(thanks || 'Thanks! I got your request and will get back to you soon.');
          scrollToProfileCard();
          if (form.elements.preferredContact && form.elements.preferredContact.value === '') {
            var textOpt = form.querySelector('input[name="preferredContact"][value="Text"]');
            if (textOpt) textOpt.checked = true;
          }
          updateServiceUi(form);
        }).catch(function (err) {
          status.textContent = (err && err.message) ? err.message : ('Something went wrong. Please call or text ' + PHONE + '.');
        }).then(function () {
          delete status.dataset.busy;
          if (submit) submit.disabled = false;
        });
        return;
      }

      var subject = quick ? ((service ? service + ' ' : '') + 'Quick Profile inquiry: ' + name) : ((isDropIn(service) ? 'Drop-In Care request: ' : (isWaitlistGroom(service) ? 'Waitlist request: ' : 'Request: ')) +
        petName + ' (' + service + ')');
      var photosOmitted = photoCount > 0;
      window.location.href = 'mailto:' + encodeURIComponent(cfg.email) +
        '?subject=' + encodeURIComponent(subject) +
        '&body=' + encodeURIComponent(mailtoBody(payload, photosOmitted));
      status.textContent = photosOmitted
        ? 'Opening your email app. Photos cannot be attached this way — please text a picture to ' + PHONE + ' after you send the email. If nothing happens, email ' + cfg.email + ' or call or text ' + PHONE + '.'
        : 'Opening your email app. If nothing happens, email ' + cfg.email + ' or call or text ' + PHONE + '.';
      }

      fitPhotoBudget(chosen).then(finishPayload, function () { finishPayload(chosen); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();
