/* Price builder. Every number below comes from Jessica's live site:
   - In-salon prices: salon-prices.html (Nov 2026 salon price sheet)
   - In-home prices: home page "Pricing & policies" ($110 / $90 / $40, small dogs 20 lb and under)
   - Coat surcharge $10-40: home page "Common breed surcharges"
   - Matting or behavior fee $15-$100: salon-prices.html
   null as a high price means the sheet says "$X+" (no top price). */
(function () {
  var SALON_SIZES = [
    { id: 's',  name: 'Small',       hint: '1\u201315 lb' },
    { id: 'm',  name: 'Medium',      hint: '15\u201340 lb' },
    { id: 'l',  name: 'Large',       hint: '40\u201380 lb' },
    { id: 'xl', name: 'Extra Large', hint: '81 lb and up' }
  ];
  var SALON = [
    { id: 'hyg',  name: 'Hygiene Package', smoothOnly: false,
      desc: 'Brush out, nail trim, ear cleaning, teeth brushing, sanitary trim',
      p: { s: [50, 50], m: [50, 50], l: [50, 50], xl: [75, 75] } },
    { id: 'bath', name: 'Basic Bath', smoothOnly: true,
      desc: 'Smooth coats only. Simple bath, blow dry, nail trim, ear cleaning',
      p: { s: [30, 45], m: [45, 65], l: [65, 85], xl: [75, 100] } },
    { id: 'dbath', name: 'Deluxe Bath', smoothOnly: false,
      desc: 'Shampoo and conditioner, berry facial, brush out, blow dry, nail trim, ear cleaning, teeth brushing, de-shed if needed',
      p: { s: [50, 85], m: [75, 120], l: [95, 170], xl: [150, null] } },
    { id: 'dtrim', name: 'Deluxe Bath + Trim', smoothOnly: false,
      desc: 'Everything in Deluxe Bath, plus a face, feet, and tail trim',
      p: { s: [75, 105], m: [105, 145], l: [125, 175], xl: [180, null] } },
    { id: 'full', name: 'Full Service Groom', smoothOnly: false,
      desc: 'Everything in Deluxe Bath, plus a full body haircut or trim',
      p: { s: [85, 115], m: [110, 155], l: [130, 195], xl: [200, null] } }
  ];
  var HOME_SIZES = [{ id: 'h', name: 'Small', hint: '20 lb and under' }];
  var HOME = [
    { id: 'hfull', name: 'Full Groom at your home', desc: 'A full groom with a haircut or breed-style trim', p: { h: [110, 110] }, coat: true },
    { id: 'hbath', name: 'Bath & Tidy at your home', desc: 'A bath and a neat, tidy finish', p: { h: [90, 90] }, coat: true },
    { id: 'hnail', name: 'Nail trim visit', desc: 'A quick nail trim at your door', p: { h: [40, 40] }, coat: false }
  ];
  var COATS = [
    { id: 'smooth', name: 'Smooth or short coat', hint: 'Short, sleek hair that is easy to brush', surcharge: false },
    { id: 'fluffy', name: 'Longer or fluffy coat', hint: 'Not thick or curly', surcharge: false },
    { id: 'thick',  name: 'Thick, curly, or double coat', hint: 'Doodles, Schnauzers, Cocker mixes, Pomeranians, German Shepherds, Huskies', surcharge: true }
  ];
  var SURCHARGE = [10, 40], MATTING = [15, 100];

  var state = { where: 'home', size: 'h', coat: 'fluffy', service: 'hfull', mats: false };
  var $ = function (id) { return document.getElementById(id); };
  function money(n) { return '$' + (n % 1 ? n.toFixed(2) : n); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function radio(name, value, label, hint, checked, disabled) {
    return '<label class="pb-opt"><input type="radio" name="' + name + '" value="' + value + '"' + (checked ? ' checked' : '') + (disabled ? ' disabled' : '') + '>' +
      '<span class="pb-box">' + esc(label) + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span></label>';
  }
  function list() { return state.where === 'home' ? HOME : SALON; }
  function sizes() { return state.where === 'home' ? HOME_SIZES : SALON_SIZES; }

  function fixState() {
    var sz = sizes();
    if (!sz.some(function (s) { return s.id === state.size; })) state.size = sz[0].id;
    var sv = list();
    var cur = sv.filter(function (s) { return s.id === state.service; })[0];
    if (!cur || (cur.smoothOnly && state.coat !== 'smooth')) {
      cur = sv.filter(function (s) { return !(s.smoothOnly && state.coat !== 'smooth'); })[0];
      state.service = cur.id;
    }
  }

  function render() {
    fixState();
    $('pb-where').innerHTML =
      radio('where', 'home', 'At your home', 'Small dogs, 20 lb and under. Now booking.', state.where === 'home') +
      radio('where', 'salon', 'At my salon', 'All sizes. Salon spots are currently booked, so you would join the waitlist.', state.where === 'salon');
    $('pb-size').innerHTML = sizes().map(function (s) { return radio('size', s.id, s.name, s.hint, state.size === s.id); }).join('');
    $('pb-size-hint').textContent = state.where === 'home'
      ? 'In-home grooming is for dogs 20 lb and under. For a bigger dog, choose \u201cAt my salon.\u201d'
      : 'Pick the size group closest to your dog\u2019s weight.';
    $('pb-coat').innerHTML = COATS.map(function (c) { return radio('coat', c.id, c.name, c.hint, state.coat === c.id); }).join('');
    $('pb-mats-wrap').innerHTML = '<label class="pb-check"><input type="checkbox" id="pb-mats"' + (state.mats ? ' checked' : '') + '><span>My dog has mats or tangles</span></label>';
    $('pb-service').innerHTML = list().map(function (s) {
      var off = s.smoothOnly && state.coat !== 'smooth';
      return radio('service', s.id, s.name, off ? 'Smooth coats only' : s.desc, state.service === s.id, off);
    }).join('');
    result();
  }

  function result() {
    var sv = list().filter(function (s) { return s.id === state.service; })[0];
    var coat = COATS.filter(function (c) { return c.id === state.coat; })[0];
    var base = sv.p[state.size];
    var low = base[0], high = base[1], open = base[1] === null;
    var lines = [['Starting price for ' + sv.name, open ? money(base[0]) + '+' : (base[0] === base[1] ? money(base[0]) : money(base[0]) + '\u2013' + money(base[1]))]];
    var showSur = (state.where === 'salon' || sv.coat) && coat.surcharge;
    if (showSur) { low += SURCHARGE[0]; if (!open) high += SURCHARGE[1]; lines.push(['Possible coat surcharge', '+' + money(SURCHARGE[0]) + '\u2013' + money(SURCHARGE[1])]); }
    var extraNote = '';
    if (state.mats) {
      if (state.where === 'salon') { low += MATTING[0]; if (!open) high += MATTING[1]; lines.push(['Possible matting fee', '+' + money(MATTING[0]) + '\u2013' + money(MATTING[1])]); }
      else extraNote = 'Mats or tangles can add time and cost. I will talk it over with you before I start.';
    }
    var total = open ? 'Starting at ' + money(low) : (low === high ? 'Starting at ' + money(low) : 'Starting at ' + money(low));
    var range = open ? 'Often ' + money(low) + ' and up' : (low === high ? 'One price: ' + money(low) : 'Possible range: ' + money(low) + '\u2013' + money(high));
    var status = state.where === 'home'
      ? '<span class="pb-status">Now booking in-home grooming</span>'
      : '<span class="pb-status">Salon: currently booked, join the waitlist</span>';
    var cta = state.where === 'home'
      ? '<a class="btn btn-primary btn-sm" href="/index.html#book">Request a visit</a>'
      : '<a class="btn btn-primary btn-sm" href="/index.html#book">Join the waitlist</a>';
    $('pb-out').innerHTML = status +
      '<h2>Your estimate</h2>' +
      '<p class="pb-price">' + total + '<small>' + range + '</small></p>' +
      '<ul class="pb-lines">' + lines.map(function (l) { return '<li><span>' + esc(l[0]) + '</span><span>' + l[1] + '</span></li>'; }).join('') + '</ul>' +
      (extraNote ? '<p class="pb-note">' + esc(extraNote) + '</p>' : '') +
      '<p class="pb-note"><strong>Final price is confirmed at the groom,</strong> with your groomer, at check-in. Every dog is different, so this is a starting estimate, not a quote.</p>' +
      (state.where === 'salon' ? '<p class="pb-note">Salon sizes are by weight: Small 1\u201315 lb, Medium 15\u201340 lb, Large 40\u201380 lb, Extra Large 81 lb and up.</p>' : '<p class="pb-note">Travel is free within 10 miles.</p>') +
      '<div class="pb-cta">' + cta + '<a class="btn btn-ghost btn-sm" href="sms:+18015776782">Text (801) 577-6782</a></div>';
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.closest || !t.closest('.pb-wrap')) return;
    if (t.name === 'where') state.where = t.value;
    else if (t.name === 'size') state.size = t.value;
    else if (t.name === 'coat') state.coat = t.value;
    else if (t.name === 'service') state.service = t.value;
    else if (t.id === 'pb-mats') state.mats = t.checked;
    render();
  });
  document.addEventListener('DOMContentLoaded', render);
})();
