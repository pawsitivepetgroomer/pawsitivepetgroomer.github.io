/* Ask a Groomer floating consultation bubble (local draft).
   Free and custom-built: no third-party chat service.

   Questions post to the same Google Apps Script web app the booking /
   waitlist form uses (URL in assets/ppg-backend-config.js), with
   type: 'ask'. The script saves the question on the "Ask a Groomer"
   sheet tab and emails pawsitivepetgroomer@gmail.com.

   The live Apps Script requires, for type 'ask': name, an email or a
   10-digit phone, a topic from its list, a question, and consent: true.
   This short form has no topic picker, so it sends topic: 'Other', and
   consent: true because the note under the button tells visitors this is
   grooming advice only.

   If no script URL is available, or sending fails, it opens a pre-filled
   email to pawsitivepetgroomer@gmail.com instead. */
(function () {
  'use strict';

  if (window.__ppgAskGroomerBubble) return;
  window.__ppgAskGroomerBubble = true;

  var PHONE = '(801) 577-6782';
  var EMAIL = 'pawsitivepetgroomer@gmail.com';
  var FALLBACK_SCRIPT = 'https://script.google.com/macros/s/AKfycbxbNjuvb7MfnYgKHuog-9t-qH0L3yV0MB6szvYL4WdwvsDflcI_uQtHb4Tntx6LGdI8lw/exec';

  var me = document.currentScript;
  var base = me && me.src ? me.src.replace(/[^\/]*$/, '') : '/assets/';

  function scriptUrl() {
    var cfg = window.PPG_CONFIG || {};
    if (/^https:\/\/script\.google\.com\//.test(cfg.scriptUrl || '')) return cfg.scriptUrl;
    // Pages that do not load ppg-backend-config.js use the same live URL.
    if (window.PPG_CONFIG && cfg.scriptUrl === '') return '';
    return FALLBACK_SCRIPT;
  }

  function loadStyles() {
    if (document.querySelector('link[data-agb-css]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = base + 'ask-groomer-bubble.css';
    l.setAttribute('data-agb-css', '');
    document.head.appendChild(l);
  }

  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path fill="#fff" d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-4.6 3.6A.6.6 0 0 1 3.4 20V17H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>' +
    '<circle cx="8" cy="10.5" r="1.3" fill="#2F4A3F"/><circle cx="12" cy="10.5" r="1.3" fill="#2F4A3F"/><circle cx="16" cy="10.5" r="1.3" fill="#2F4A3F"/>' +
    '</svg>';

  var launch, panel, backdrop, lastFocus;

  function build() {
    launch = document.createElement('button');
    launch.type = 'button';
    launch.className = 'agb-launch';
    launch.id = 'agb-launch';
    launch.setAttribute('aria-haspopup', 'dialog');
    launch.setAttribute('aria-expanded', 'false');
    launch.setAttribute('aria-controls', 'agb-panel');
    launch.setAttribute('aria-label', 'Ask a Groomer: open the question form');
    launch.innerHTML = ICON + '<span>Ask a Groomer</span>';

    backdrop = document.createElement('div');
    backdrop.className = 'agb-backdrop';
    backdrop.hidden = true;

    panel = document.createElement('div');
    panel.className = 'agb-panel';
    panel.id = 'agb-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'agb-title');
    panel.setAttribute('aria-describedby', 'agb-sub');
    panel.innerHTML =
      '<div class="agb-head">' +
        '<h2 class="agb-title" id="agb-title">Ask a Groomer</h2>' +
        '<p class="agb-sub" id="agb-sub">Have a coat, brushing, or grooming question? Ask Jessica \u2014 <span class="agb-cred">26 years in the animal industry \u00b7 Master Groomer</span>.</p>' +
        '<button type="button" class="agb-close" aria-label="Close Ask a Groomer">\u00d7</button>' +
      '</div>' +
      '<div class="agb-body">' +
        '<div class="agb-form-wrap">' +
          '<form class="agb-form" novalidate>' +
            '<div class="agb-field"><label for="agb-name">Your name</label>' +
              '<input id="agb-name" name="name" type="text" autocomplete="name" required></div>' +
            '<div class="agb-field"><label for="agb-contact">Best way to reach you <span>(phone or email)</span></label>' +
              '<input id="agb-contact" name="contact" type="text" autocomplete="email" required></div>' +
            '<div class="agb-field"><label for="agb-breed">Dog\u2019s breed / coat <span>(optional)</span></label>' +
              '<input id="agb-breed" name="breed" type="text" placeholder="Mini Doodle, Senior Lab"></div>' +
            '<div class="agb-field"><label for="agb-question">Your question</label>' +
              '<textarea id="agb-question" name="question" rows="3" required></textarea></div>' +
            '<div class="agb-hp" aria-hidden="true"><label for="agb-website">Leave this empty</label>' +
              '<input id="agb-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>' +
            '<button type="submit" class="agb-send">Send Question</button>' +
            '<p class="agb-status" role="status" aria-live="polite"></p>' +
            '<p class="agb-note">Grooming advice only, not a diagnosis or treatment. For health concerns, please see your vet.</p>' +
          '</form>' +
        '</div>' +
        '<div class="agb-quick">' +
          '<a class="agb-text" href="sms:+18015776782"><span aria-hidden="true">\u2706</span> Text Jessica: ' + PHONE + '</a>' +
          '<p class="agb-lessons">Want hands-on help? <a href="/learn-to-groom/">See 1-on-1 home lessons</a></p>' +
        '</div>' +
      '</div>';

    document.body.appendChild(launch);
    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    launch.addEventListener('click', open);
    backdrop.addEventListener('click', close);
    panel.querySelector('.agb-close').addEventListener('click', close);
    panel.querySelector('.agb-form').addEventListener('submit', onSubmit);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) close();
    });
    document.addEventListener('click', function (e) {
      if (panel.hidden) return;
      if (panel.contains(e.target) || launch.contains(e.target)) return;
      close();
    });
  }

  function open() {
    lastFocus = document.activeElement;
    panel.hidden = false;
    backdrop.hidden = false;
    // next frame so the transition runs
    requestAnimationFrame(function () {
      panel.classList.add('is-open');
      backdrop.classList.add('is-open');
    });
    launch.setAttribute('aria-expanded', 'true');
    var first = panel.querySelector('#agb-name');
    var done = panel.querySelector('.agb-done');
    setTimeout(function () {
      if (done) panel.querySelector('.agb-close').focus({ preventScroll: true });
      else if (first) first.focus({ preventScroll: true });
    }, 60);
  }

  function close() {
    panel.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    launch.setAttribute('aria-expanded', 'false');
    setTimeout(function () {
      if (!panel.classList.contains('is-open')) {
        panel.hidden = true;
        backdrop.hidden = true;
      }
    }, 200);
    launch.focus({ preventScroll: true });
  }

  function mark(field, bad) {
    field.classList.toggle('invalid', !!bad);
    if (bad) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }

  function setStatus(el, text, error) {
    el.textContent = text || '';
    el.classList.toggle('is-error', !!error);
  }

  function splitContact(value) {
    var v = String(value || '').trim();
    if (v.indexOf('@') !== -1) {
      return /^\S+@\S+\.\S+$/.test(v) ? { email: v, phone: '' } : null;
    }
    var digits = v.replace(/\D/g, '');
    if (digits.length === 11 && digits.charAt(0) === '1') digits = digits.slice(1);
    if (digits.length === 10) return { email: '', phone: v };
    return null;
  }

  function mailtoFallback(p) {
    var body = [
      'Name: ' + p.name,
      'Phone: ' + p.phone,
      'Email: ' + p.email,
      'Breed / coat: ' + p.breed,
      '',
      'Question:',
      p.question
    ].join('\n');
    window.location.href = 'mailto:' + EMAIL +
      '?subject=' + encodeURIComponent('Ask a Groomer question from ' + p.name) +
      '&body=' + encodeURIComponent(body);
  }

  function showDone(ref, viaEmail) {
    var wrap = panel.querySelector('.agb-form-wrap');
    wrap.innerHTML =
      '<div class="agb-done" role="status" aria-live="polite">' +
        '<div class="agb-done-icon" aria-hidden="true">\ud83d\udc3e</div>' +
        '<h3>' + (viaEmail ? 'Almost there!' : 'Got it! Jessica will get back to you soon.') + '</h3>' +
        '<p>' + (viaEmail
          ? 'Your email app should open with your question filled in. Just tap Send. If it does not open, email ' + EMAIL + ' or text ' + PHONE + '.'
          : 'Thanks for your question. You can also text Jessica anytime.') + '</p>' +
        (ref ? '<p class="agb-ref">Your reference is ' + ref + '.</p>' : '') +
      '</div>';
  }

  function onSubmit(ev) {
    ev.preventDefault();
    var form = ev.currentTarget;
    var status = form.querySelector('.agb-status');
    var send = form.querySelector('.agb-send');
    var nameEl = form.elements.name;
    var contactEl = form.elements.contact;
    var qEl = form.elements.question;

    if (String(form.elements.website.value || '').trim()) { showDone('', false); return; }

    [nameEl, contactEl, qEl].forEach(function (f) { mark(f, false); });
    var name = String(nameEl.value || '').trim();
    var contact = splitContact(contactEl.value);
    var question = String(qEl.value || '').trim();
    var first = null;
    if (!name) { mark(nameEl, true); first = first || nameEl; }
    if (!contact) { mark(contactEl, true); first = first || contactEl; }
    if (!question) { mark(qEl, true); first = first || qEl; }
    if (first) {
      setStatus(status, !contact && String(contactEl.value || '').trim()
        ? 'Please enter a phone number with area code, or an email address.'
        : 'Please fill in the highlighted fields.', true);
      first.focus();
      return;
    }

    var payload = {
      type: 'ask',
      source: 'Website Ask a Groomer bubble',
      name: name,
      email: contact.email,
      phone: contact.phone,
      petName: '',
      breed: String(form.elements.breed.value || '').trim(),
      topic: 'Other',
      question: question,
      consent: true,
      photos: [],
      page: location.pathname
    };

    var url = scriptUrl();
    if (!url) {
      mailtoFallback(payload);
      showDone('', true);
      return;
    }

    send.disabled = true;
    setStatus(status, 'Sending your question\u2026', false);
    fetch(url, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = {};
        try { data = JSON.parse(text); } catch (e) { data = {}; }
        if (!res.ok || data.ok === false || data.ok !== true) {
          var err = new Error(data.error || 'send failed');
          err.fromServer = data.ok === false;
          throw err;
        }
        return data;
      });
    }).then(function (data) {
      showDone(data && data.ref ? data.ref : '', false);
    }).catch(function (err) {
      send.disabled = false;
      if (err && err.fromServer) {
        setStatus(status, err.message, true);
        return;
      }
      mailtoFallback(payload);
      setStatus(status, 'Opening your email app so your question can reach Jessica. If nothing happens, text ' + PHONE + '.', false);
    });
  }

  function init() {
    loadStyles();
    build();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
