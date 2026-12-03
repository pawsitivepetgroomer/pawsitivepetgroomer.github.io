(function(){
  document.documentElement.classList.add('js');
  var toggle=document.querySelector('.nav-toggle'),nav=document.getElementById('site-nav');
  if(toggle&&nav){
    toggle.addEventListener('click',function(){var o=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',o);toggle.setAttribute('aria-label',o?'Close menu':'Open menu');});
    nav.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');});});
  }
  var els=document.querySelectorAll('.reveal');
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.12,rootMargin:'0px 0px -40px 0px'});
    els.forEach(function(el){io.observe(el);});
  } else els.forEach(function(el){el.classList.add('in');});
  var gm=document.getElementById('gallery-more'),gal=document.getElementById('gallery');
  if(gm&&gal){
    gal.classList.add('collapsed'); gm.hidden=false;
    gm.addEventListener('click',function(){
      var open=gal.classList.toggle('collapsed')===false;
      gm.setAttribute('aria-expanded',open); gm.textContent=open?'Show fewer photos':'Show more photos';
      gal.querySelectorAll('.g-more').forEach(function(el){el.classList.add('in');});
      if(!open) gal.scrollIntoView({behavior:'smooth'});
    });
  }
  var y=document.getElementById('year'); if(y) y.textContent=new Date().getFullYear();
  // Waitlist / booking form is handled in assets/waitlist-form.js
})();
