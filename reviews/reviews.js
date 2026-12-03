(function(){
  var REVIEWS_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxbNjuvb7MfnYgKHuog-9t-qH0L3yV0MB6szvYL4WdwvsDflcI_uQtHb4Tntx6LGdI8lw/exec';
  var MAX_PHOTOS = 3;
  var MAX_EDGE = 1600;
  var JPEG_QUALITY = 0.85;

  var form = document.getElementById('review-form');
  var status = document.getElementById('review-status');
  var list = document.getElementById('reviews-list');
  var empty = document.getElementById('reviews-empty');
  var summary = document.getElementById('reviews-summary');
  var averageEl = document.getElementById('reviews-average');
  var photoInput = document.getElementById('r-photos');
  var previews = document.getElementById('photo-previews');
  var compressedPhotos = [];

  function starsText(n){
    n = Math.max(0, Math.min(5, Math.round(n)));
    return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  }
  function escapeHtml(s){
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function showSummary(avg, count){
    if (!summary || !averageEl) return;
    if (!count){ summary.hidden = true; return; }
    summary.hidden = false;
    var rounded = Math.round(avg * 10) / 10;
    var label = rounded + ' out of 5, from ' + count + (count === 1 ? ' review' : ' reviews');
    averageEl.innerHTML = '<span class="review-stars" aria-hidden="true">' + starsText(Math.round(avg)) + '</span> ' +
      '<strong>' + escapeHtml(String(rounded)) + '</strong> <span>' + escapeHtml(label) + '</span>';
  }
  function showEmpty(){
    if (list) list.innerHTML = '';
    if (empty){
      empty.hidden = false;
      empty.innerHTML = 'Be the first to share your pup\'s story! <a href="#leave-a-review">Leave a Review</a>';
    }
    showSummary(0, 0);
  }
  function cardHtml(r){
    var name = escapeHtml(r.name || 'A client');
    var dog = r.dog ? ' <span>for ' + escapeHtml(r.dog) + '</span>' : '';
    var stars = Number(r.stars) || 0;
    var photos = Array.isArray(r.photos) ? r.photos.filter(Boolean).slice(0, MAX_PHOTOS) : [];
    var photoHtml = '';
    if (photos.length){
      photoHtml = '<div class="review-photos">' + photos.map(function(p){
        var src = escapeHtml(typeof p === 'string' ? p : (p.src || ''));
        var cap = p.caption ? '<figcaption>' + escapeHtml(p.caption) + '</figcaption>' : '';
        var alt = escapeHtml(p.alt || ('Photo of ' + (r.dog || 'a pup') + ' from an approved review'));
        return src ? '<figure><img src="' + src + '" alt="' + alt + '" loading="lazy">' + cap + '</figure>' : '';
      }).join('') + '</div>';
    }
    return '<article class="review-card reveal in">' +
      '<div class="review-card-top">' +
        '<p class="review-stars" aria-label="' + stars + ' out of 5 stars"><span aria-hidden="true">' + starsText(stars) + '</span></p>' +
        '<p class="review-meta"><strong>' + name + '</strong>' + dog + '</p>' +
      '</div>' +
      '<p class="review-text">' + escapeHtml(r.text || '') + '</p>' +
      photoHtml +
    '</article>';
  }
  function renderApproved(reviews){
    if (!list) return;
    if (!reviews.length){ showEmpty(); return; }
    if (empty) empty.hidden = true;
    list.innerHTML = reviews.map(function(r){ return cardHtml(r); }).join('');
    var total = reviews.reduce(function(s, r){ return s + (Number(r.stars) || 0); }, 0);
    showSummary(total / reviews.length, reviews.length);
  }

  function loadReviews(){
    fetch(REVIEWS_ENDPOINT + (REVIEWS_ENDPOINT.indexOf('?') === -1 ? '?' : '&') + 'action=reviews')
      .then(function(res){ if (!res.ok) throw new Error('Could not load reviews'); return res.json(); })
      .then(function(data){
        var rows = (data && data.reviews) || [];
        if (!rows.length) showEmpty();
        else renderApproved(rows);
      })
      .catch(function(){
        showEmpty();
      });
  }

  function compressImage(file){
    return new Promise(function(resolve, reject){
      if (!file || !file.type || file.type.indexOf('image/') !== 0){
        reject(new Error('Please choose a photo.'));
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function(){
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (w > MAX_EDGE || h > MAX_EDGE){
          if (w >= h){ h = Math.round(h * MAX_EDGE / w); w = MAX_EDGE; }
          else { w = Math.round(w * MAX_EDGE / h); h = MAX_EDGE; }
        }
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        var dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        resolve(dataUrl);
      };
      img.onerror = function(){
        URL.revokeObjectURL(url);
        reject(new Error('That photo could not be read. Please try another.'));
      };
      img.src = url;
    });
  }
  function renderPhotoPreviews(){
    if (!previews) return;
    if (!compressedPhotos.length){ previews.hidden = true; previews.innerHTML = ''; return; }
    previews.hidden = false;
    previews.innerHTML = compressedPhotos.map(function(src, i){
      return '<figure><img src="' + src + '" alt="Photo ' + (i + 1) + ' ready to send"><button type="button" class="photo-remove" data-i="' + i + '" aria-label="Remove photo ' + (i + 1) + '">Remove</button></figure>';
    }).join('');
  }
  if (previews){
    previews.addEventListener('click', function(ev){
      var btn = ev.target.closest('.photo-remove');
      if (!btn) return;
      compressedPhotos.splice(Number(btn.getAttribute('data-i')), 1);
      renderPhotoPreviews();
    });
  }
  if (photoInput){
    photoInput.addEventListener('change', function(){
      var files = Array.prototype.slice.call(photoInput.files || [], 0);
      photoInput.value = '';
      var room = MAX_PHOTOS - compressedPhotos.length;
      if (room <= 0){
        if (status) status.textContent = 'You can add up to 3 photos.';
        return;
      }
      if (files.length > room){
        files = files.slice(0, room);
        if (status) status.textContent = 'Only the first ' + room + ' photo' + (room === 1 ? '' : 's') + ' could be added (3 is the limit).';
      }
      files.reduce(function(chain, file){
        return chain.then(function(){
          return compressImage(file).then(function(dataUrl){
            compressedPhotos.push(dataUrl);
            renderPhotoPreviews();
          });
        });
      }, Promise.resolve()).catch(function(err){
        if (status) status.textContent = err.message || 'That photo could not be added.';
      });
    });
  }

  if (form){
    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      var ok = true, first = null;
      form.querySelectorAll('[required]').forEach(function(f){
        var bad;
        if (f.type === 'checkbox') bad = !f.checked;
        else if (f.type === 'radio') bad = !form.querySelector('input[name="' + f.name + '"]:checked');
        else bad = !String(f.value || '').trim();
        if (f.type === 'radio'){
          form.querySelectorAll('input[name="' + f.name + '"]').forEach(function(r){ r.classList.toggle('invalid', bad); });
        } else {
          f.classList.toggle('invalid', bad);
        }
        f.setAttribute('aria-invalid', bad ? 'true' : 'false');
        if (bad){ ok = false; first = first || f; }
      });
      var email = form.elements.email;
      if (email && email.value.trim() && !/^\S+@\S+\.\S+$/.test(email.value.trim())){
        email.classList.add('invalid');
        ok = false;
        first = first || email;
        if (status) status.textContent = 'Please check your email address, or leave it blank.';
      } else if (email) email.classList.remove('invalid');
      var initial = form.elements.lastInitial;
      if (initial && initial.value.trim() && !/^[A-Za-z]$/.test(initial.value.trim())){
        initial.classList.add('invalid');
        ok = false;
        first = first || initial;
        if (status) status.textContent = 'Please enter just one letter for the last initial.';
      }
      if (!ok){
        if (status && status.textContent.indexOf('Please') !== 0) status.textContent = 'Please fill in the highlighted fields and the permission box.';
        if (first && first.focus) first.focus();
        return;
      }
      var payload = {
        type: 'review',
        firstName: form.elements.firstName.value.trim(),
        lastInitial: form.elements.lastInitial.value.trim(),
        dog: form.elements.dog.value.trim(),
        stars: Number((form.querySelector('input[name="stars"]:checked') || {}).value || 0),
        text: form.elements.text.value.trim(),
        email: email ? email.value.trim() : '',
        consent: !!(form.elements.consent && form.elements.consent.checked),
        photos: compressedPhotos.slice(0, MAX_PHOTOS),
        website: (form.elements.website && form.elements.website.value) || ''
      };
      if (status) status.textContent = 'Sending your review\u2026';
      var btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      fetch(REVIEWS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).then(function(res){ return res.json().catch(function(){ return { ok: res.ok }; }); })
        .then(function(data){
          if (data && data.ok === false) throw new Error(data.error || 'Please try again.');
          form.reset();
          compressedPhotos = [];
          renderPhotoPreviews();
          if (status) status.textContent = 'Thank you! I read every review, and it will appear on the site once I approve it.';
        })
        .catch(function(err){
          if (status) status.textContent = (err && err.message) ? err.message : 'Something went wrong. You can also email pawsitivepetgroomer@gmail.com, or call or text (801) 577-6782.';
        })
        .then(function(){ if (btn) btn.disabled = false; });
    });
  }

  loadReviews();
})();
