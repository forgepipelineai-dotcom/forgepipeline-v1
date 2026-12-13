/**
 * ForgePipeline AI — Shared Site Navigation
 * Injected into every 02_Website page via <script src="/nav.js"></script>
 *
 * TO ADD A PAGE TO THE NAV:
 *   • INDUSTRIES: uncomment the entry in the INDUSTRIES array below.
 *   • TOP_NAV: add to TOP_NAV (non-industry top-level links).
 *   • FOOTER: add to FOOTER_COMPANY or FOOTER_INDUSTRIES as appropriate.
 *   • One change here → all pages updated on next deploy.
 *
 * Pages gate: only entries present in these arrays appear in the nav.
 * Unbuilt pages (insurance, tax, property mgmt) are commented out.
 */

(function () {
  'use strict';

  /* ============================================================
     PUBLISHED PAGE CONFIG — edit here, nowhere else
     ============================================================ */

  var INDUSTRIES = [
    // Uncomment each line when the page ships and is deployed.
    { slug: '/contractor-answering-service',      label: 'Contractors Hub',      icon: '🔨' },
    { slug: '/roofing-answering-service',          label: 'Roofing',              icon: '🏠' },
    { slug: '/hvac-answering-service',             label: 'HVAC',                 icon: '❄️' },
    { slug: '/plumbing-answering-service',         label: 'Plumbing',             icon: '🔧' },
    { slug: '/electrical-answering-service',       label: 'Electrical',           icon: '⚡' },
    { slug: '/home-services-answering-service',    label: 'Home Services',        icon: '🌲' },
    // { slug: '/insurance-answering-service',     label: 'Insurance',            icon: '🛡️' },
    // { slug: '/tax-answering-service',           label: 'Tax',                  icon: '📋' },
    // { slug: '/property-management-answering-service', label: 'Property Mgmt', icon: '🏢' },
  ];

  var TOP_NAV = [
    // 'INDUSTRIES' is a special token — renders the dropdown here
    { slug: 'INDUSTRIES', label: 'Industries' },
    { slug: '/how-it-works',           label: 'How It Works' },
    { slug: '/pricing',                label: 'Pricing' },
    { slug: '/missed-call-calculator', label: 'Calculator' },
    { slug: '/ai-receptionist',        label: 'AI Receptionist' },
  ];

  var FOOTER_INDUSTRIES = INDUSTRIES; // auto-syncs

  var FOOTER_COMPANY = [
    { slug: '/how-it-works',           label: 'How It Works' },
    { slug: '/pricing',                label: 'Pricing' },
    { slug: '/ai-receptionist',        label: 'AI Receptionist' },
    { slug: '/missed-call-calculator', label: 'Missed-Call Calculator' },
    // { slug: '/about', label: 'About' }, // uncomment when built
  ];

  var FOOTER_LEGAL = [
    { slug: '/privacy-policy',    label: 'Privacy Policy' },
    { slug: '/sms-terms',         label: 'SMS Terms' },
    { slug: '/terms-of-service',  label: 'Terms of Service' },
  ];

  var CTA_HREF  = 'https://cal.com/trevorgreen';
  var CTA_LABEL = 'Claim Your Founding Spot';
  var LOGIN_HREF = 'https://app.forgepipelineai.com/auth/login';
  var HOME_HREF  = 'https://forgepipelineai.com';
  var PHONE_LABEL = '470-934-3444';
  var PHONE_HREF  = 'tel:+14709343444';

  /* ============================================================
     HELPERS
     ============================================================ */

  function currentPath() {
    // window.FP_CURRENT_PATH can be set before nav.js loads for explicit override
    return (window.FP_CURRENT_PATH || window.location.pathname).replace(/\/+$/, '') || '/';
  }

  function isActive(slug) {
    if (slug === 'INDUSTRIES') return false;
    var p = currentPath();
    return slug === '/' ? p === '/' : p === slug || p.startsWith(slug + '/');
  }

  function isIndustryActive() {
    var p = currentPath();
    return INDUSTRIES.some(function (i) { return p === i.slug || p.startsWith(i.slug + '/'); });
  }

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'className') el.className = attrs[k];
      else if (k === 'innerHTML') el.innerHTML = attrs[k];
      else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (!c) return;
        el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return el;
  }

  /* ============================================================
     CSS — injected once
     ============================================================ */

  var CSS = [
    /* ---- tokens ---- */
    ':root{--fp-bg:#08131e;--fp-panel:#101f2e;--fp-line:#2b3c4c;--fp-text:#f8fafc;--fp-muted:#bac8d6;--fp-orange:#FF6A00;}',

    /* ---- skip link ---- */
    '.fp-skip{position:fixed;z-index:9999;top:10px;left:10px;padding:10px 14px;background:var(--fp-panel);color:var(--fp-text);border-radius:8px;font-size:.88rem;transform:translateY(-200%);transition:transform .15s;}',
    '.fp-skip:focus{transform:none;}',

    /* ---- header ---- */
    '.fp-header{position:relative;z-index:200;border-bottom:1px solid #ffffff18;background:#07111b;}',
    '.fp-header-inner{display:flex;align-items:center;min-height:72px;gap:16px;justify-content:space-between;width:min(1240px,calc(100% - 80px));margin-inline:auto;}',

    /* ---- brand ---- */
    '.fp-brand{display:flex;align-items:center;gap:8px;font-size:1rem;font-weight:850;letter-spacing:-.04em;color:var(--fp-text);text-decoration:none;white-space:nowrap;}',
    '.fp-brand sup{font-size:.55em;}',

    /* ---- top nav ---- */
    '.fp-nav{display:flex;align-items:center;gap:clamp(10px,1.8vw,26px);}',
    '.fp-nav a,.fp-nav button{color:var(--fp-muted);font-size:.88rem;font-weight:650;background:none;border:none;cursor:pointer;padding:0;line-height:1;text-decoration:none;font-family:inherit;}',
    '.fp-nav a:hover,.fp-nav button:hover,.fp-nav a.fp-active,.fp-nav button.fp-active{color:var(--fp-orange);}',

    /* ---- dropdown trigger ---- */
    '.fp-dropdown-wrap{position:relative;}',
    '.fp-dropdown-btn{display:flex;align-items:center;gap:5px;}',
    '.fp-dropdown-btn::after{content:"";display:inline-block;width:7px;height:4px;border-left:1.5px solid;border-bottom:1.5px solid;transform:rotate(-45deg);transition:transform .2s;margin-top:-2px;}',
    '.fp-dropdown-wrap.fp-open .fp-dropdown-btn::after{transform:rotate(135deg);margin-top:2px;}',
    '.fp-dropdown{display:none;position:absolute;top:calc(100% + 10px);left:50%;transform:translateX(-50%);min-width:230px;background:var(--fp-panel);border:1px solid var(--fp-line);border-radius:12px;padding:8px;box-shadow:0 12px 36px #00000055;z-index:300;}',
    '.fp-dropdown-wrap.fp-open .fp-dropdown{display:block;}',
    '.fp-dropdown a{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:8px;color:var(--fp-muted);font-size:.88rem;font-weight:600;text-decoration:none;transition:background .12s,color .12s;}',
    '.fp-dropdown a:hover{background:#ffffff0d;color:var(--fp-text);}',
    '.fp-dropdown a.fp-active{color:var(--fp-orange);}',
    '.fp-dropdown-icon{font-size:.95rem;width:20px;text-align:center;flex-shrink:0;}',

    /* ---- header actions ---- */
    '.fp-header-actions{display:flex;align-items:center;gap:10px;}',
    '.fp-login-link{color:var(--fp-muted);font-size:.86rem;font-weight:650;text-decoration:none;}',
    '.fp-login-link:hover{color:var(--fp-orange);}',

    /* ---- shared button ---- */
    '.fp-btn{display:inline-flex;justify-content:center;align-items:center;min-height:44px;border-radius:9px;padding:9px 17px;font:770 .86rem/1.25 system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer;border:none;white-space:nowrap;}',
    '.fp-btn-primary{background:linear-gradient(135deg,#ffaf63,#FF6A00);border:1px solid #ffc389;color:#211204;box-shadow:0 6px 22px #ef690922;}',
    '.fp-btn-primary:hover{background:#ffc082;}',
    '.fp-btn-outline{background:#091624bf;border:1px solid #5d7184;color:var(--fp-text);}',
    '.fp-btn-outline:hover{border-color:var(--fp-orange);}',

    /* ---- hamburger button ---- */
    '.fp-hamburger{display:none;flex-direction:column;justify-content:center;align-items:center;gap:5px;width:44px;height:44px;background:none;border:1px solid var(--fp-line);border-radius:9px;cursor:pointer;padding:0;flex-shrink:0;}',
    '.fp-hamburger span{display:block;width:20px;height:2px;background:var(--fp-muted);border-radius:1px;transition:transform .2s,opacity .2s;}',
    '.fp-hamburger.fp-open span:nth-child(1){transform:translateY(7px) rotate(45deg);}',
    '.fp-hamburger.fp-open span:nth-child(2){opacity:0;}',
    '.fp-hamburger.fp-open span:nth-child(3){transform:translateY(-7px) rotate(-45deg);}',

    /* ---- mobile drawer ---- */
    '.fp-mobile-drawer{display:none;position:fixed;inset:0 0 0 0;top:72px;z-index:199;background:#07111bfa;padding:16px;overflow-y:auto;}',
    '.fp-mobile-drawer.fp-open{display:block;}',
    '.fp-mobile-nav a,.fp-mobile-nav button{display:flex;align-items:center;gap:10px;width:100%;padding:13px 14px;color:var(--fp-muted);font-size:.97rem;font-weight:650;text-decoration:none;background:none;border:none;cursor:pointer;font-family:inherit;border-bottom:1px solid var(--fp-line);}',
    '.fp-mobile-nav a:hover,.fp-mobile-nav a.fp-active{color:var(--fp-orange);}',
    '.fp-mobile-industries-btn{justify-content:space-between;}',
    '.fp-mobile-industries-btn::after{content:"›";font-size:1.2rem;color:var(--fp-muted);transition:transform .2s;}',
    '.fp-mobile-industries-btn.fp-open::after{transform:rotate(90deg);}',
    '.fp-mobile-submenu{display:none;padding-left:16px;background:#0a1724;}',
    '.fp-mobile-submenu.fp-open{display:block;}',
    '.fp-mobile-submenu a{font-size:.9rem;padding:11px 14px;}',
    '.fp-mobile-cta{display:grid;gap:10px;margin-top:16px;padding-top:16px;border-top:1px solid var(--fp-line);}',

    /* ---- sticky bottom bar (mobile) ---- */
    '.fp-sticky-bar{display:none;position:fixed;bottom:0;left:0;right:0;z-index:198;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:#07111bf5;border-top:1px solid var(--fp-line);}',
    '.fp-sticky-bar-inner{display:grid;grid-template-columns:1fr 1fr;gap:9px;}',

    /* ---- footer ---- */
    '.fp-footer{padding:48px 0 32px;border-top:1px solid var(--fp-line);background:var(--fp-bg);}',
    '.fp-footer-inner{width:min(1240px,calc(100% - 80px));margin-inline:auto;}',
    '.fp-footer-grid{display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:28px 20px;margin-bottom:36px;}',
    '.fp-footer-brand{font-size:1rem;font-weight:850;letter-spacing:-.04em;color:var(--fp-text);text-decoration:none;}',
    '.fp-footer-brand sup{font-size:.55em;}',
    '.fp-footer-tagline{color:var(--fp-muted);font-size:.88rem;margin-top:8px;line-height:1.5;max-width:28ch;}',
    '.fp-footer-col h4{font-size:.74rem;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--fp-orange);margin:0 0 12px;}',
    '.fp-footer-col a{display:block;color:var(--fp-muted);font-size:.88rem;text-decoration:none;margin-bottom:7px;line-height:1.4;}',
    '.fp-footer-col a:hover{color:var(--fp-text);}',
    '.fp-footer-bottom{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding-top:20px;border-top:1px solid var(--fp-line);}',
    '.fp-footer-copy{font-size:.78rem;color:#4a6070;}',

    /* ---- responsive ---- */
    '@media(max-width:1000px){.fp-header-inner{width:calc(100% - 48px);}}',
    '@media(max-width:860px){',
    '  .fp-nav{display:none;}',
    '  .fp-login-link{display:none;}',
    '  .fp-header-cta{display:none;}',
    '  .fp-hamburger{display:flex;}',
    '  .fp-sticky-bar{display:block;}',
    '  .fp-footer-grid{grid-template-columns:1fr 1fr;}',
    '}',
    '@media(max-width:480px){',
    '  .fp-header-inner{width:calc(100% - 32px);}',
    '  .fp-footer-inner{width:calc(100% - 32px);}',
    '  .fp-footer-grid{grid-template-columns:1fr;}',
    '}',
  ].join('\n');

  /* ============================================================
     INJECT CSS
     ============================================================ */

  if (!document.getElementById('fp-nav-css')) {
    var styleEl = document.createElement('style');
    styleEl.id = 'fp-nav-css';
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
  }

  /* ============================================================
     BUILD HEADER
     ============================================================ */

  function buildDropdown() {
    var wrap = h('div', { className: 'fp-dropdown-wrap' });
    var btn = h('button', {
      className: 'fp-dropdown-btn fp-nav-industries' + (isIndustryActive() ? ' fp-active' : ''),
      'aria-haspopup': 'true',
      'aria-expanded': 'false',
      'aria-label': 'Industries submenu'
    }, ['Industries']);
    var menu = h('div', { className: 'fp-dropdown', role: 'menu' });

    INDUSTRIES.forEach(function (item) {
      var a = h('a', {
        href: HOME_HREF + item.slug,
        className: isActive(item.slug) ? 'fp-active' : '',
        role: 'menuitem'
      });
      a.appendChild(h('span', { className: 'fp-dropdown-icon' }, [item.icon]));
      a.appendChild(document.createTextNode(item.label));
      menu.appendChild(a);
    });

    wrap.appendChild(btn);
    wrap.appendChild(menu);

    // Toggle on click
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = wrap.classList.toggle('fp-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    // Close when clicking outside
    document.addEventListener('click', function () {
      wrap.classList.remove('fp-open');
      btn.setAttribute('aria-expanded', 'false');
    });

    return wrap;
  }

  function buildHeader() {
    var header = h('header', { className: 'fp-header', role: 'banner' });
    var inner = h('div', { className: 'fp-header-inner' });

    // Brand
    var brand = h('a', { href: HOME_HREF, className: 'fp-brand', 'aria-label': 'ForgePipeline AI — home' });
    brand.innerHTML = 'ForgePipeline<sup>AI</sup>';
    inner.appendChild(brand);

    // Desktop nav
    var nav = h('nav', { className: 'fp-nav', 'aria-label': 'Site navigation' });
    TOP_NAV.forEach(function (item) {
      if (item.slug === 'INDUSTRIES') {
        nav.appendChild(buildDropdown());
      } else {
        nav.appendChild(h('a', {
          href: HOME_HREF + item.slug,
          className: isActive(item.slug) ? 'fp-active' : ''
        }, [item.label]));
      }
    });
    inner.appendChild(nav);

    // Actions
    var actions = h('div', { className: 'fp-header-actions' });
    actions.appendChild(h('a', { href: LOGIN_HREF, className: 'fp-login-link' }, ['Log in']));
    var ctaBtn = h('a', {
      href: CTA_HREF,
      className: 'fp-btn fp-btn-primary fp-header-cta',
      target: '_blank',
      rel: 'noopener',
      onclick: 'if(typeof fireCTAClick==="function")fireCTAClick("nav-cta")'
    }, [CTA_LABEL]);
    actions.appendChild(ctaBtn);

    // Hamburger
    var hamBtn = h('button', {
      className: 'fp-hamburger',
      'aria-label': 'Toggle navigation menu',
      'aria-expanded': 'false',
      'aria-controls': 'fp-mobile-drawer'
    });
    hamBtn.appendChild(h('span', {}));
    hamBtn.appendChild(h('span', {}));
    hamBtn.appendChild(h('span', {}));
    actions.appendChild(hamBtn);

    inner.appendChild(actions);
    header.appendChild(inner);

    // Mobile drawer
    var drawer = h('div', {
      className: 'fp-mobile-drawer',
      id: 'fp-mobile-drawer',
      role: 'navigation',
      'aria-label': 'Mobile navigation'
    });
    var mobileNav = h('div', { className: 'fp-mobile-nav' });

    // Home link
    mobileNav.appendChild(h('a', { href: HOME_HREF }, ['🏠 Home']));

    // Industries accordion
    var indBtn = h('button', { className: 'fp-mobile-industries-btn', 'aria-expanded': 'false' }, ['Industries']);
    var indSub = h('div', { className: 'fp-mobile-submenu', id: 'fp-mobile-industries' });
    INDUSTRIES.forEach(function (item) {
      indSub.appendChild(h('a', {
        href: HOME_HREF + item.slug,
        className: isActive(item.slug) ? 'fp-active' : ''
      }, [item.icon + ' ' + item.label]));
    });
    indBtn.addEventListener('click', function () {
      var open = indBtn.classList.toggle('fp-open');
      indSub.classList.toggle('fp-open', open);
      indBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    mobileNav.appendChild(indBtn);
    mobileNav.appendChild(indSub);

    // Top nav links (skip INDUSTRIES token)
    TOP_NAV.forEach(function (item) {
      if (item.slug === 'INDUSTRIES') return;
      mobileNav.appendChild(h('a', {
        href: HOME_HREF + item.slug,
        className: isActive(item.slug) ? 'fp-active' : ''
      }, [item.label]));
    });

    // CTA in drawer
    var drawerCTA = h('div', { className: 'fp-mobile-cta' });
    drawerCTA.appendChild(h('a', {
      href: CTA_HREF,
      className: 'fp-btn fp-btn-primary',
      target: '_blank',
      rel: 'noopener'
    }, [CTA_LABEL]));
    drawerCTA.appendChild(h('a', { href: LOGIN_HREF, className: 'fp-btn fp-btn-outline' }, ['Log in']));
    mobileNav.appendChild(drawerCTA);

    drawer.appendChild(mobileNav);
    header.appendChild(drawer);

    // Hamburger toggle
    hamBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = drawer.classList.toggle('fp-open');
      hamBtn.classList.toggle('fp-open', open);
      hamBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
    });

    // Close drawer when a link is clicked inside
    drawer.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') {
        drawer.classList.remove('fp-open');
        hamBtn.classList.remove('fp-open');
        hamBtn.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
      }
    });

    return header;
  }

  /* ============================================================
     BUILD FOOTER
     ============================================================ */

  function buildFooter() {
    var footer = h('footer', { className: 'fp-footer', role: 'contentinfo' });
    var inner = h('div', { className: 'fp-footer-inner' });
    var grid = h('div', { className: 'fp-footer-grid' });

    // Col 1 — Brand + tagline
    var col1 = h('div', { className: 'fp-footer-col' });
    var brandLink = h('a', { href: HOME_HREF, className: 'fp-footer-brand' });
    brandLink.innerHTML = 'ForgePipeline<sup>AI</sup>';
    col1.appendChild(brandLink);
    col1.appendChild(h('p', { className: 'fp-footer-tagline' },
      ['AI receptionist for contractors and home service companies. Tara answers every call, 24/7.']));
    grid.appendChild(col1);

    // Col 2 — Industries
    var col2 = h('div', { className: 'fp-footer-col' });
    col2.appendChild(h('h4', {}, ['Industries']));
    FOOTER_INDUSTRIES.forEach(function (item) {
      col2.appendChild(h('a', { href: HOME_HREF + item.slug }, [item.label]));
    });
    grid.appendChild(col2);

    // Col 3 — Company
    var col3 = h('div', { className: 'fp-footer-col' });
    col3.appendChild(h('h4', {}, ['Company']));
    FOOTER_COMPANY.forEach(function (item) {
      col3.appendChild(h('a', { href: HOME_HREF + item.slug }, [item.label]));
    });
    grid.appendChild(col3);

    // Col 4 — Contact + Legal
    var col4 = h('div', { className: 'fp-footer-col' });
    col4.appendChild(h('h4', {}, ['Contact']));
    col4.appendChild(h('a', { href: PHONE_HREF }, ['📞 ' + PHONE_LABEL]));
    col4.appendChild(h('a', { href: CTA_HREF, target: '_blank', rel: 'noopener' }, [CTA_LABEL]));
    col4.appendChild(h('h4', { style: 'margin-top:18px' }, ['Legal']));
    FOOTER_LEGAL.forEach(function (item) {
      col4.appendChild(h('a', { href: HOME_HREF + item.slug }, [item.label]));
    });
    grid.appendChild(col4);

    inner.appendChild(grid);

    // Bottom bar
    var bottom = h('div', { className: 'fp-footer-bottom' });
    bottom.appendChild(h('p', { className: 'fp-footer-copy' },
      ['© 2026 ForgePipeline AI · Tara is an AI receptionist. She does not provide trade advice or repair instructions.']));
    inner.appendChild(bottom);

    footer.appendChild(inner);

    // Sticky mobile CTA bar
    var stickyBar = h('div', { className: 'fp-sticky-bar', 'aria-hidden': 'true' });
    var stickyInner = h('div', { className: 'fp-sticky-bar-inner' });
    stickyInner.appendChild(h('a', { href: PHONE_HREF, className: 'fp-btn fp-btn-outline' }, ['📞 Call Tara']));
    stickyInner.appendChild(h('a', {
      href: CTA_HREF,
      className: 'fp-btn fp-btn-primary',
      target: '_blank',
      rel: 'noopener'
    }, [CTA_LABEL]));
    stickyBar.appendChild(stickyInner);
    footer.appendChild(stickyBar);

    return footer;
  }

  /* ============================================================
     INJECT — wait for DOM ready
     ============================================================ */

  function inject() {
    // Skip link
    if (!document.querySelector('.fp-skip')) {
      var skip = h('a', { href: '#main', className: 'fp-skip' }, ['Skip to main content']);
      document.body.insertBefore(skip, document.body.firstChild);
    }

    // Remove existing inline skip links to avoid duplicates
    document.querySelectorAll('a[href="#main"]:not(.fp-skip)').forEach(function (el) {
      if (el.textContent.trim() === 'Skip to main content') el.remove();
    });

    // Header — prepend to body (after skip link)
    if (!document.querySelector('.fp-header')) {
      var existingHeader = document.querySelector('header.header, header[class*="header"]');
      var newHeader = buildHeader();
      if (existingHeader) {
        existingHeader.parentNode.replaceChild(newHeader, existingHeader);
      } else {
        var skip2 = document.querySelector('.fp-skip');
        skip2 ? skip2.after(newHeader) : document.body.prepend(newHeader);
      }
    }

    // Footer — append to body
    if (!document.querySelector('.fp-footer')) {
      var existingFooter = document.querySelector('footer.footer, footer[class*="footer"]');
      var oldSticky = document.querySelector('.mobile-cta');
      if (oldSticky) oldSticky.remove();
      var newFooter = buildFooter();
      if (existingFooter) {
        existingFooter.parentNode.replaceChild(newFooter, existingFooter);
      } else {
        document.body.appendChild(newFooter);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }

  /* ============================================================
     EXPORT — pages can call window.FP_NAV.addIndustry() etc.
     ============================================================ */
  window.FP_NAV = {
    industries: INDUSTRIES,
    reload: inject
  };

})();
