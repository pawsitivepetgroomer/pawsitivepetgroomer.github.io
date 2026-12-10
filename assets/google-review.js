/* Google review link. Paste Jessica's link between the quotes (for example
   https://g.page/r/XXXX/review or https://search.google.com/local/writereview?placeid=XXXX).
   While it is empty, every "Leave a Google review" button stays hidden. */
(function(){
  var GOOGLE_REVIEW_URL = 'https://g.page/r/CRraTXwyNPPJEBM/review';
  if (!GOOGLE_REVIEW_URL) return;
  var links = document.querySelectorAll('[data-google-review]');
  for (var i = 0; i < links.length; i++){
    links[i].setAttribute('href', GOOGLE_REVIEW_URL);
    links[i].hidden = false;
  }
})();
