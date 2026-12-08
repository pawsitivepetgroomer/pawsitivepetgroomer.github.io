/* ONE place to change booking days and hours.
   Every <span class="js-hours"> on the site is filled from this line. */
window.PPG_HOURS = 'Tuesday\u2013Friday, 10 AM\u20134 PM';
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('.js-hours').forEach(function (el) { el.textContent = window.PPG_HOURS; });
});
