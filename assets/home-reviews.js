/* Home page "Kind words": shows up to 3 approved reviews. Stays hidden if there are none. */
(function(){
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbxbNjuvb7MfnYgKHuog-9t-qH0L3yV0MB6szvYL4WdwvsDflcI_uQtHb4Tntx6LGdI8lw/exec';
  var section = document.getElementById('kind-words');
  var grid = document.getElementById('kind-words-list');
  if (!section || !grid) return;
  function esc(s){
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function stars(n){ n = Math.max(0, Math.min(5, Math.round(n))); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
  fetch(ENDPOINT + '?action=reviews')
    .then(function(r){ if (!r.ok) throw new Error('no'); return r.json(); })
    .then(function(data){
      var rows = ((data && data.reviews) || []).slice(0, 3);
      if (!rows.length) return;
      grid.innerHTML = rows.map(function(r){
        var s = Number(r.stars) || 0;
        var dog = r.dog ? ' <span>for ' + esc(r.dog) + '</span>' : '';
        return '<article class="review-card">' +
          '<div class="review-card-top"><p class="review-stars" aria-label="' + s + ' out of 5 stars"><span aria-hidden="true">' + stars(s) + '</span></p>' +
          '<p class="review-meta"><strong>' + esc(r.name || 'A client') + '</strong>' + dog + '</p></div>' +
          '<p class="review-text">' + esc(r.text || '') + '</p></article>';
      }).join('');
      section.hidden = false;
    })
    .catch(function(){ /* leave hidden */ });
})();
