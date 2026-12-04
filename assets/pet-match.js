/* Pup's Perfect Match (URL /pet-match/).
   Free and client-side: picks come from /assets/pet-match-data.json (rules map).
   The temporary profile lives in this browser only (localStorage).
   The email button always falls back to a pre-filled email to Jessica until the
   backend is updated to accept the 'starter-profile' type. */
(function () {
  'use strict';
  var KEY = 'ppg_pet_profile_v1';
  var DATA = null, state = { petName: '', breed: '', coat: '', skin: 'normal', size: '', coatFromBreed: false };
  var $ = function (id) { return document.getElementById(id); };

  function cfg() {
    var c = window.PPG_CONFIG || {};
    var o = window.PPG_PETMATCH_CONFIG || {};
    var url = /^https:\/\/script\.google\.com\//.test(o.scriptUrl || c.scriptUrl || '') ? (o.scriptUrl || c.scriptUrl) : '';
    // starterReady stays false until the new backend code is deployed.
    // Backend is not updated yet: never POST; always use the mailto fallback.
    return { scriptUrl: url, starterReady: false,
             preview: /[?&]preview=1/.test(location.search),
             email: c.email || 'pawsitivepetgroomer@gmail.com', phone: c.phone || '(801) 577-6782' };
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }

  // ---- temporary profile (this device only) ----
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ petName: state.petName, breed: state.breed, coat: state.coat, skin: state.skin, size: state.size, savedAt: new Date().toISOString() })); } catch (e) {}
  }
  function clearSaved() { try { localStorage.removeItem(KEY); } catch (e) {} }

  // ---- build the form pieces from the data ----
  function radios(container, name, items, extra) {
    container.innerHTML = Object.keys(items).map(function (k) {
      var it = items[k];
      var label = typeof it === 'string' ? it : it.label, hint = typeof it === 'string' ? '' : (it.hint || '');
      return '<label><input type="radio" name="' + name + '" value="' + esc(k) + '"><span class="pm-card">' + esc(label) + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span></label>';
    }).join('');
  }
  function setRadio(name, v) {
    var nodes = document.querySelectorAll('input[name="' + name + '"]');
    Array.prototype.forEach.call(nodes, function (n) { n.checked = (n.value === v); });
  }

  function findBreed(text) {
    var t = String(text || '').trim().toLowerCase();
    if (!t) return null;
    var exact = DATA.breeds.filter(function (b) { return b.name.toLowerCase() === t; })[0];
    if (exact) return exact;
    var starts = DATA.breeds.filter(function (b) { return b.name.toLowerCase().indexOf(t) === 0; });
    return starts.length === 1 && t.length >= 4 ? starts[0] : null;
  }

  // ---- recommendations from the rules map ----
  function uniq(a) { var s = {}; return a.filter(function (x) { if (s[x]) return false; s[x] = 1; return true; }); }
  function recommend(coat, skin, size) {
    var R = DATA.rules;
    var brushing = (R.brushing[coat] || []).slice();
    var bathing = (R.bathing[skin] || R.bathing.normal).slice();
    var skinCoat = uniq((R.skinCoatByCoat[coat] || []).concat(R.skinCoatBySkin[skin] || []));
    var paws = (R.paws.bySize[size || ''] || R.paws.bySize['']).concat(R.paws.all, R.paws.bySkin[skin] || [], R.paws.optionalAll || []);
    var map = { 'Brushing': brushing, 'Bathing': bathing, 'Skin & Coat': skinCoat, 'Paws & Nails': uniq(paws) };
    return DATA.groups.map(function (g) { return { name: g, ids: map[g] || [] }; }).filter(function (g) { return g.ids.length; });
  }

  function render() {
    var results = $('pm-results'), empty = $('pm-empty'), emailBox = $('pm-email');
    if (!state.coat) { results.hidden = true; emailBox.hidden = true; empty.hidden = false; return; }
    empty.hidden = true; results.hidden = false; emailBox.hidden = false;
    var coat = DATA.coats[state.coat], nm = state.petName ? state.petName : 'your pup';
    $('pm-results-title').textContent = (state.petName ? state.petName + '\u2019s' : 'Your pup\u2019s') + ' at-home picks';
    $('pm-tip').innerHTML = '<strong>A tip for ' + esc(coat.label.toLowerCase()) + ' coats</strong>' + esc(coat.tip) + '<small>\u2014 Jessica, 26+ years grooming</small>';
    var groups = recommend(state.coat, state.skin, state.size);
    $('pm-groups').innerHTML = groups.map(function (g) {
      return '<div class="pm-group"><h3>' + esc(g.name) + '</h3><ul class="pm-items">' + g.ids.map(function (id) {
        var p = DATA.products[id]; if (!p) return '';
        var optional = /optional/i.test(p.name);
        return '<li class="pm-item"><div class="pm-item-text"><span class="pm-item-name">' + esc(p.name) + '</span><span class="pm-item-brand">' + esc(p.brand) + '</span><span class="pm-item-why">' + esc(p.why) + '</span></div>' +
          '<a class="btn btn-primary" href="' + esc(p.url) + '" target="_blank" rel="sponsored nofollow noopener">See it on Amazon<span class="sr-only"> (paid link)</span></a></li>';
      }).join('') + '</ul></div>';
    }).join('');
    var vet = $('pm-vet');
    if ((DATA.rules.vetNoteSkins || []).indexOf(state.skin) !== -1) { vet.hidden = false; vet.textContent = DATA.vetNote; } else { vet.hidden = true; }
    // email box pre-fill
    var en = $('pm-em-name'); if (!en.value) en.value = state.petName || '';
    // upgrade link carries the answers into the waitlist page
    var q = [];
    if (state.petName) q.push('petName=' + encodeURIComponent(state.petName));
    if (state.breed) q.push('breed=' + encodeURIComponent(state.breed));
    if (state.coat) q.push('coat=' + encodeURIComponent(state.coat));
    if (state.size) q.push('size=' + encodeURIComponent(state.size));
    $('pm-upgrade-link').href = '/index.html' + (q.length ? '?' + q.join('&') : '') + '#book';
  }

  function showAuto(msg) { var a = $('pm-auto'); if (msg) { a.textContent = msg; a.hidden = false; } else { a.hidden = true; } }

  function sync() {
    setRadio('coat', state.coat); setRadio('skin', state.skin); setRadio('size', state.size);
    $('pm-name').value = state.petName; $('pm-breed').value = state.breed;
  }

  function onBreed() {
    var text = $('pm-breed').value;
    state.breed = text.trim();
    var b = findBreed(text);
    if (b) {
      state.breed = b.name;
      if (b.coat) { state.coat = b.coat; state.coatFromBreed = true; showAuto('Filled in from the breed: ' + DATA.coats[b.coat].label + '. Change it if your pup\u2019s coat looks different.'); }
      else { showAuto('Mixed / other: please choose the coat that looks closest.'); }
      if (b.size && !state.size) state.size = b.size;
      setRadio('coat', state.coat); setRadio('size', state.size);
    } else if (state.coatFromBreed && !text.trim()) { showAuto(''); }
    save(); render();
  }

  function init() {
    radios($('pm-coats'), 'coat', DATA.coats);
    radios($('pm-skins'), 'skin', DATA.skins);
    radios($('pm-sizes'), 'size', DATA.sizes);
    $('pm-breeds').innerHTML = DATA.breeds.map(function (b) { return '<option value="' + esc(b.name) + '"></option>'; }).join('');

    var saved = load();
    if (saved) {
      state.petName = saved.petName || ''; state.breed = saved.breed || ''; state.coat = saved.coat || '';
      state.skin = saved.skin || 'normal'; state.size = saved.size || '';
      if (state.coat) {
        $('pm-welcome').hidden = false;
        $('pm-welcome-text').textContent = state.petName ? 'Welcome back! Here are ' + state.petName + '\u2019s picks.' : 'Welcome back! Here are your pup\u2019s picks.';
      }
    }
    var p = new URLSearchParams(location.search);   // allows /pet-match/?breed=Poodle... (also used for screenshots)
    if (p.get('petName')) state.petName = p.get('petName').slice(0, 40);
    if (p.get('breed')) { state.breed = p.get('breed').slice(0, 60); }
    sync();
    if (p.get('breed')) { onBreed(); }
    if (p.get('coat') && DATA.coats[p.get('coat')]) { state.coat = p.get('coat'); }
    if (p.get('skin') && DATA.skins[p.get('skin')]) { state.skin = p.get('skin'); }
    if (p.get('size') && DATA.sizes[p.get('size')]) { state.size = p.get('size'); }
    sync(); render();

    $('pm-name').addEventListener('input', function () { state.petName = this.value.trim(); save(); render(); });
    $('pm-breed').addEventListener('input', onBreed);
    $('pm-breed').addEventListener('change', onBreed);
    $('pm-form').addEventListener('change', function (ev) {
      var t = ev.target; if (!t || t.type !== 'radio') return;
      state[t.name] = t.value;
      if (t.name === 'coat') { state.coatFromBreed = false; showAuto(''); }
      save(); render();
    });
    $('pm-form').addEventListener('submit', function (ev) { ev.preventDefault(); });
    $('pm-reset').addEventListener('click', function () {
      clearSaved(); state = { petName: '', breed: '', coat: '', skin: 'normal', size: '', coatFromBreed: false };
      $('pm-welcome').hidden = true; showAuto(''); sync(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('pm-email-form').addEventListener('submit', onEmailSubmit);
  }

  // ---- optional email opt-in (Starter Profile / Email List) ----
  function setStatus(msg, ok) { var s = $('pm-email-status'); s.textContent = msg; s.className = 'pm-status ' + (ok ? 'ok' : 'bad'); }

  function onEmailSubmit(ev) {
    ev.preventDefault();
    var f = ev.target, c = cfg();
    var name = f.elements.petName.value.trim(), email = f.elements.email.value.trim(), consent = f.elements.consent.checked;
    [f.elements.petName, f.elements.email, f.elements.consent].forEach(function (e) { e.classList.remove('invalid'); });
    if (f.elements.website.value) { setStatus('Thanks! Check your inbox soon.', true); return; }
    var bad = null;
    if (!name) bad = f.elements.petName;
    else if (!/^\S+@\S+\.\S+$/.test(email)) bad = f.elements.email;
    else if (!consent) bad = f.elements.consent;
    if (bad) {
      bad.classList.add('invalid'); bad.focus();
      setStatus(bad === f.elements.consent ? 'Please tick the box so I know it\u2019s okay to email you.' : (bad === f.elements.email ? 'Please check your email address.' : 'Please add your pup\u2019s name.'), false);
      return;
    }
    var payload = {
      type: 'starter-profile', source: "Pup's Perfect Match page",
      email: email, petName: name, breed: state.breed || '', coat: DATA.coats[state.coat] ? DATA.coats[state.coat].label : state.coat,
      coatId: state.coat, skin: DATA.skins[state.skin] ? DATA.skins[state.skin].label : state.skin, size: state.size ? DATA.sizes[state.size] : '',
      consent: true,
      consentText: 'Yes, please email me my pup\u2019s picks and occasional grooming tips from Jessica Jean Pawsitive Pet Groomer. I can unsubscribe any time.',
      consentAt: new Date().toISOString(), page: location.pathname,
      website: ''
    };
    var btn = $('pm-email-btn'); btn.disabled = true;
    function done() {
      btn.disabled = false;
      setStatus('Thank you! Your pup\u2019s picks are on their way. You can unsubscribe any time.', true);
      f.elements.email.value = ''; f.elements.consent.checked = false;
    }
    if (c.preview) { setTimeout(function () { setStatus('Preview only: nothing was sent. When this goes live, you\u2019ll see a thank-you here.', true); btn.disabled = false; }, 150); return; }
    if (c.scriptUrl && c.starterReady) {
      fetch(c.scriptUrl, { method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
        .then(function (r) { return r.text(); })
        .then(function (t) { var d = {}; try { d = JSON.parse(t); } catch (e) {} if (d.ok === false) throw new Error(d.error || 'error'); done(); })
        .catch(function () { btn.disabled = false; setStatus('Hmm, that didn\u2019t go through. Please try again, or text ' + c.phone + '.', false); });
    } else {
      // Backend not updated yet: open a pre-filled email to Jessica instead.
      var body = ['Please add me to your email list.', '', 'Email: ' + email, 'Pup: ' + name, 'Breed: ' + payload.breed, 'Coat: ' + payload.coat, 'Skin: ' + payload.skin, 'Size: ' + payload.size, '', 'I agree: ' + payload.consentText].join('\n');
      location.href = 'mailto:' + c.email + '?subject=' + encodeURIComponent('Email me my pup\u2019s picks') + '&body=' + encodeURIComponent(body);
      btn.disabled = false; setStatus('Your email app should open with a note ready to send.', true);
    }
  }

  function start() {
    fetch('/assets/pet-match-data.json').then(function (r) { return r.json(); }).then(function (d) { DATA = d; init(); })
      .catch(function () { var e = $('pm-empty'); if (e) e.innerHTML = '<p>Sorry, the picks didn\u2019t load. Please refresh, or call or text (801) 577-6782.</p>'; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
