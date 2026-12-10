/* Salon owner request form in the "Book For Your Salon" (#fill-in) section.
   Uses the same free Google Apps Script web app as the waitlist form
   (assets/ppg-backend-config.js). It is sent as a normal "lead", so it lands
   in the Bookings & Leads sheet and emails Jessica. Salon name, city, and
   dates are written into the Notes text and dates into "preferred", because
   the sheet has no separate salon columns. If the script is not set, or it
   fails, the form opens a pre-filled email to pawsitivepetgroomer@gmail.com. */
(function () {
  'use strict';

  var PHONE = '(801) 577-6782';
  var EMAIL = 'pawsitivepetgroomer@gmail.com';

  function liveScriptUrl(url) {
    return /^https:\/\/script\.google\.com\//.test(url || '');
  }

  function val(form, name) {
    var el = form.elements[name];
    return el && typeof el.value === 'string' ? el.value.trim() : '';
  }

  function onReady() {
    var form = document.getElementById('salon-form');
    if (!form) return;
    var status = document.getElementById('salon-status');
    var submit = document.getElementById('salon-submit');
    var cfg = window.PPG_CONFIG || {};

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (val(form, 'website')) { status.textContent = 'Thanks! I will be in touch.'; return; }

      form.querySelectorAll('.invalid').forEach(function (el) {
        el.classList.remove('invalid');
        el.removeAttribute('aria-invalid');
      });

      var dates = val(form, 'dates');
      var salon = val(form, 'salon');
      var city = val(form, 'city');
      var name = val(form, 'name');
      var phone = val(form, 'phone');
      var email = val(form, 'email');
      var extra = val(form, 'notes');

      var ok = true, first = null;
      function fail(field) {
        if (!field) return;
        field.classList.add('invalid');
        field.setAttribute('aria-invalid', 'true');
        ok = false;
        first = first || field;
      }
      if (!dates) fail(form.elements.dates);
      if (!salon) fail(form.elements.salon);
      if (!city) fail(form.elements.city);
      if (!name) fail(form.elements.name);
      if (phone.replace(/\D/g, '').length < 10) fail(form.elements.phone);
      if (email && !/^\S+@\S+\.\S+$/.test(email)) fail(form.elements.email);
      if (!ok) {
        status.textContent = 'Please fill in the highlighted fields (phone needs 10 digits).';
        if (first) first.focus();
        return;
      }

      var notes = [
        'Temp / fill-in groomer request from a salon',
        'Salon name: ' + salon,
        'City: ' + city,
        'Dates needed: ' + dates
      ];
      if (extra) notes.push('Anything else: ' + extra);

      var payload = {
        type: 'lead',
        source: 'Website salon temp groomer form',
        name: name,
        phone: phone,
        email: email,
        city: city,
        service: 'Book For Your Salon (temp groomer)',
        serviceText: 'Book For Your Salon (temp groomer)',
        preferred: dates,
        notes: notes.join('\n'),
        photos: []
      };

      function mailto() {
        var body = [
          'Temp groomer request',
          'Dates needed: ' + dates,
          'Salon name: ' + salon,
          'City: ' + city,
          'Name: ' + name,
          'Phone: ' + phone,
          'Email: ' + email,
          '',
          'Anything else:',
          extra
        ].join('\n');
        window.location.href = 'mailto:' + EMAIL +
          '?subject=' + encodeURIComponent('Temp groomer request: ' + salon) +
          '&body=' + encodeURIComponent(body);
        status.textContent = 'Opening your email app. If nothing happens, email ' + EMAIL + ' or call or text ' + PHONE + '.';
      }

      if (!liveScriptUrl(cfg.scriptUrl)) { mailto(); return; }

      status.textContent = 'Sending your request\u2026';
      if (submit) submit.disabled = true;
      fetch(cfg.scriptUrl, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).then(function (res) {
        return res.text().then(function (text) {
          var data = {};
          try { data = JSON.parse(text); } catch (e) { data = {}; }
          if (!res.ok || data.ok === false) throw new Error(data.error || 'send failed');
          return data;
        });
      }).then(function (data) {
        var ref = data && data.ref ? ' Your reference is ' + data.ref + '.' : '';
        status.textContent = 'Thanks! I got your request and will get back to you soon.' + ref + ' You can also call or text ' + PHONE + '.';
        form.reset();
      }).catch(function () {
        mailto();
      }).then(function () {
        if (submit) submit.disabled = false;
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();
