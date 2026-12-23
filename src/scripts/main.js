/* Huakui Knitting — interactions (vanilla, ~3KB) */
(function () {
  'use strict';

  /* ---- mobile nav ---- */
  var toggle = document.querySelector('.nav-toggle');
  var mobile = document.querySelector('.nav-mobile');
  if (toggle && mobile) {
    toggle.addEventListener('click', function () {
      var open = mobile.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    mobile.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        mobile.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---- language switcher ---- */
  var langBtn = document.querySelector('.lang-toggle');
  var langMenu = document.querySelector('.lang-menu');
  if (langBtn && langMenu) {
    langBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = langMenu.classList.toggle('open');
      langBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function () {
      langMenu.classList.remove('open');
      langBtn.setAttribute('aria-expanded', 'false');
    });
  }

  /* ---- homepage factory video ---- */
  var factoryVideo = document.querySelector('.hero-video video');
  if (factoryVideo) {
    factoryVideo.muted = true;
    factoryVideo.play().catch(function () {
      // A browser may defer playback until it has enough data or a user interaction.
    });
  }

  /* ---- portfolio product-line navigation ---- */
  var portfolioLinks = Array.from(document.querySelectorAll('.portfolio-line[href^="#"]'));
  if (portfolioLinks.length) {
    var portfolioSections = portfolioLinks.map(function (link) {
      return document.querySelector(link.getAttribute('href'));
    }).filter(Boolean);

    function setActiveProductLine(id) {
      portfolioLinks.forEach(function (link) {
        var active = link.getAttribute('href') === '#' + id;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }

    function syncProductLine() {
      var marker = window.scrollY + Math.min(240, window.innerHeight * 0.3);
      var current = portfolioSections[0];
      portfolioSections.forEach(function (section) {
        if (section.offsetTop <= marker) current = section;
      });
      if (current) setActiveProductLine(current.id);
    }

    portfolioLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        setActiveProductLine(link.getAttribute('href').slice(1));
      });
    });
    window.addEventListener('scroll', syncProductLine, { passive: true });
    window.addEventListener('resize', syncProductLine);
    window.addEventListener('hashchange', function () {
      var id = window.location.hash.slice(1);
      if (id && document.getElementById(id)) setActiveProductLine(id);
      else syncProductLine();
    });

    var initialId = window.location.hash.slice(1);
    if (initialId && document.getElementById(initialId)) setActiveProductLine(initialId);
    else syncProductLine();
  }

  /* ---- reveal on scroll ---- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && reveals.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---- product and inquiry analytics ---- */
  function trackEvent(name, parameters) {
    if (typeof window.gtag === 'function') window.gtag('event', name, parameters);
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest('a[href]');
    if (!link) return;

    var productCard = link.closest('.products-showcase-en [data-category]');
    if (productCard) {
      trackEvent('home_product_click', { product_category: productCard.dataset.category });
    }
    if (link.host === location.host && link.hash === '#inquiry') {
      trackEvent('inquiry_cta_click');
    }
  });

  /* ---- inquiry form (FormSubmit AJAX) ---- */
  var form = document.querySelector('[data-form="inquiry"]');
  if (form) {
    var inquiryStarted = false;
    form.addEventListener('input', function (event) {
      if (inquiryStarted || !event.target.matches('input:not([type="hidden"]):not(.honey), select, textarea')) return;
      inquiryStarted = true;
      trackEvent('inquiry_form_start');
    });
    var success = form.querySelector('[data-success]');
    var btn = form.querySelector('button[type="submit"]');
    var status = form.querySelector('[data-submit-status]');
    var messages = {
      en: ['Sending your inquiry. Please do not submit again.', 'Confirmation is taking longer than expected. You can email us if you need to follow up now:', 'We could not confirm receipt. Your details are still here. Please email us to check before resending:'],
      zh: ['正在发送询盘，请勿重复提交。', '仍在等待确认，询盘可能已送达。如有急事，请发邮件：', '暂未确认收到，已填内容仍保留。重复提交前，请先发邮件确认：'],
      de: ['Ihre Anfrage wird gesendet. Bitte nicht erneut absenden.', 'Wir warten auf die Bestätigung. Ihre Anfrage ist möglicherweise schon angekommen. In dringenden Fällen schreiben Sie an:', 'Der Empfang konnte nicht bestätigt werden. Ihre Angaben bleiben erhalten. Bitte fragen Sie vor einem erneuten Versand per E-Mail nach:'],
      es: ['Enviando su consulta. Por favor, no vuelva a enviarla.', 'Aún esperamos la confirmación. Es posible que su consulta ya haya llegado. Si es urgente, escríbanos a:', 'No pudimos confirmar la recepción. Sus datos se conservan. Consulte por correo antes de reenviar:'],
      fr: ['Envoi de votre demande. Veuillez ne pas la renvoyer.', 'Nous attendons la confirmation. Votre demande est peut-être déjà arrivée. En cas d’urgence, écrivez-nous à :', 'Nous n’avons pas pu confirmer la réception. Vos données sont conservées. Contactez-nous par e-mail avant de renvoyer :']
    };
    var copy = messages[document.documentElement.lang.split('-')[0]] || messages.en;
    var submitting = false;
    function showStatus(stage) {
      status.querySelector('[role="status"]').textContent = copy[stage];
      status.querySelector('a').hidden = stage === 0;
      status.hidden = false;
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (submitting) return;
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var honey = form.querySelector('.honey');
      if (honey && honey.value) return; // bot trap
      var action = form.getAttribute('action');
      var ajaxUrl = action.replace('formsubmit.co/', 'formsubmit.co/ajax/');
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      submitting = true;
      if (success) success.hidden = true;
      showStatus(0);
      if (btn) btn.disabled = true;
      var controller = new AbortController();
      var slowTimer = setTimeout(function () { showStatus(1); }, 5000);
      // Allow for the observed 64-second response before treating delivery as uncertain.
      var timeout = setTimeout(function () { controller.abort(); }, 120000);
      fetch(ajaxUrl, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) {
          if (!r.ok) throw new Error('Inquiry confirmation unavailable');
          return r.json();
        })
        .then(function (j) {
          if (j && (j.success === 'true' || j.success === true)) {
            trackEvent('generate_lead');
            form.reset();
            inquiryStarted = false;
            status.hidden = true;
            if (success) { success.hidden = false; success.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          } else {
            showStatus(2);
          }
        })
        .catch(function () {
          // Keep the buyer's brief for retry; an automatic second POST could duplicate an inquiry.
          showStatus(2);
        })
        .finally(function () {
          clearTimeout(slowTimer);
          clearTimeout(timeout);
          submitting = false;
          if (btn) btn.disabled = false;
        });
    });
  }
})();
