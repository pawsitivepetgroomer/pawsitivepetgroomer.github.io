/* Price builder.
   - Salon grooming: Jessica's estimated starting ranges given Dec 10, 2026 (Small $75-110, Medium $110-130,
     Large $140-165, Extra Large $160-200+). One range per size; no coat or matting add-on is stacked on top.
   - In-home prices: home page "Pricing & policies" ($110 / $90 / $40, small dogs 20 lb and under)
   - Coat surcharge $10-40: home page "Common breed surcharges"
   - Matting: extra surcharge $10-$50 depending on the matting (Jessica, Dec 10, 2026); not added automatically
   null as a high price means the sheet says "$X+" (no top price). */
(function () {
  var SALON_SIZES = [
    { id: 's',  name: 'Small',       hint: '1\u201315 lb' },
    { id: 'm',  name: 'Medium',      hint: '15\u201340 lb' },
    { id: 'l',  name: 'Large',       hint: '40\u201380 lb' },
    { id: 'xl', name: 'Extra Large', hint: '81 lb and up' }
  ];
  // Salon grooming: Jessica's estimated starting ranges (Dec 10, 2026). null high = "$X+" (can go higher).
  var SALON_RANGES = { s: [75, 110], m: [110, 130], l: [140, 165], xl: [160, 200, 'plus'] };
  var SALON_NOTE = 'Estimated starting range. Final price depends on size, coat condition, and behavior.';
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
  var SURCHARGE = [10, 40];

  var state = { where: 'home', size: 'h', coat: 'fluffy', service: 'hfull', mats: false };
  var $ = function (id) { return document.getElementById(id); };
  function money(n) { return '$' + (n % 1 ? n.toFixed(2) : n); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function radio(name, value, label, hint, checked, disabled) {
    return '<label class="pb-opt"><input type="radio" name="' + name + '" value="' + value + '"' + (checked ? ' checked' : '') + (disabled ? ' disabled' : '') + '>' +
      '<span class="pb-box">' + esc(label) + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span></label>';
  }
  function sizes() { return state.where === 'home' ? HOME_SIZES : SALON_SIZES; }

  function fixState() {
    var sz = sizes();
    if (!sz.some(function (s) { return s.id === state.size; })) state.size = sz[0].id;
    if (state.where === 'home') {
      var cur = HOME.filter(function (s) { return s.id === state.service; })[0];
      if (!cur || (cur.smoothOnly && state.coat !== 'smooth')) {
        cur = HOME.filter(function (s) { return !(s.smoothOnly && state.coat !== 'smooth'); })[0];
        state.service = cur.id;
      }
    }
  }

  function render() {
    fixState();
    var salon = state.where === 'salon';
    $('pb-where').innerHTML =
      radio('where', 'home', 'At your home', 'Small dogs, 20 lb and under. Now booking.', state.where === 'home') +
      radio('where', 'salon', 'Salon grooming', 'All sizes. In-salon grooming is now booking.', salon);
    $('pb-size').innerHTML = sizes().map(function (s) { return radio('size', s.id, s.name, s.hint, state.size === s.id); }).join('');
    $('pb-size-hint').textContent = state.where === 'home'
      ? 'In-home grooming is for dogs 20 lb and under. For a bigger dog, choose \u201cSalon grooming.\u201d'
      : 'Pick the size group closest to your dog\u2019s weight.';
    // Salon grooming has one estimated range per size, so the coat and service steps are only for in-home.
    var coatStep = $('pb-coat').closest('.pb-step'), svcStep = $('pb-service').closest('.pb-step');
    coatStep.hidden = salon; svcStep.hidden = salon;
    if (!salon) {
      $('pb-coat').innerHTML = COATS.map(function (c) { return radio('coat', c.id, c.name, c.hint, state.coat === c.id); }).join('');
      $('pb-mats-wrap').innerHTML = '<label class="pb-check"><input type="checkbox" id="pb-mats"' + (state.mats ? ' checked' : '') + '><span>My dog has mats or tangles</span></label>';
      $('pb-service').innerHTML = HOME.map(function (s) {
        var off = s.smoothOnly && state.coat !== 'smooth';
        return radio('service', s.id, s.name, off ? 'Smooth coats only' : s.desc, state.service === s.id, off);
      }).join('');
    }
    result();
  }

  function salonResult() {
    var size = SALON_SIZES.filter(function (s) { return s.id === state.size; })[0];
    var r = SALON_RANGES[state.size];
    var plus = r[2] === 'plus';
    var rangeTxt = money(r[0]) + '\u2013' + money(r[1]) + (plus ? '+' : '');
    $('pb-out').innerHTML =
      '<span class="pb-status">In-salon grooming is now booking</span>' +
      '<h2>Your estimate</h2>' +
      '<p class="pb-size-label">' + esc(size.name) + ' dog</p>' +
      '<p class="pb-price">' + rangeTxt + ' <small class="pb-est">estimated</small></p>' +
      '<p class="pb-note"><strong>Estimated starting range.</strong> Final price depends on size, coat condition, and behavior.</p>' +
      (plus ? '<p class="pb-note">The &ldquo;+&rdquo; means the price can go higher, depending on size and coat condition.</p>' : '') +
      '<p class="pb-note pb-wait"><strong>In-salon grooming is now booking</strong> at Pet Perfect Pet Salon in Eagle Mountain and Pleasant Grove.</p>' +
      '<div class="pb-cta"><a class="btn btn-primary btn-sm" href="/profile/?mode=detailed&amp;service=In-Salon+Grooming">Book In-Salon</a><a class="btn btn-ghost btn-sm" href="sms:+18015776782">Text (801) 577-6782</a></div>';
  }

  function result() {
    if (state.where === 'salon') { salonResult(); return; }
    var sv = HOME.filter(function (s) { return s.id === state.service; })[0];
    var coat = COATS.filter(function (c) { return c.id === state.coat; })[0];
    var base = sv.p[state.size];
    var low = base[0], high = base[1];
    var lines = [['Starting price for ' + sv.name, base[0] === base[1] ? money(base[0]) : money(base[0]) + '\u2013' + money(base[1])]];
    if (sv.coat && coat.surcharge) { low += SURCHARGE[0]; high += SURCHARGE[1]; lines.push(['Possible coat surcharge', '+' + money(SURCHARGE[0]) + '\u2013' + money(SURCHARGE[1])]); }
    var extraNote = '';
    if (state.mats) extraNote = 'Mats or tangles can add time and cost. I will talk it over with you before I start.';
    $('pb-out').innerHTML =
      '<span class="pb-status">Now booking in-home grooming</span>' +
      '<h2>Your estimate</h2>' +
      '<p class="pb-price">Starting at ' + money(low) + '<small>' + (low === high ? 'One price: ' + money(low) : 'Possible range: ' + money(low) + '\u2013' + money(high)) + '</small></p>' +
      '<ul class="pb-lines">' + lines.map(function (l) { return '<li><span>' + esc(l[0]) + '</span><span>' + l[1] + '</span></li>'; }).join('') + '</ul>' +
      (extraNote ? '<p class="pb-note">' + esc(extraNote) + '</p>' : '') +
      '<p class="pb-note"><strong>Final price is confirmed at the groom,</strong> with your groomer, at check-in. Every dog is different, so this is a starting estimate, not a quote.</p>' +
      '<p class="pb-note">Travel is free within 10 miles.</p>' +
      '<div class="pb-cta"><a class="btn btn-primary btn-sm" href="/index.html#book">Request a visit</a><a class="btn btn-ghost btn-sm" href="sms:+18015776782">Text (801) 577-6782</a></div>';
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
