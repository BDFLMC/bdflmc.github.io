(function () {
  "use strict";

  const _CFG = Object.freeze({
    endpoint: 'https://script.google.com/macros/s/AKfycbyucdzGrGbhmS1Dq-slkYBWJ_R4t4_d_FIqNeNyPBVI1rC4dMa0SA-xiD0sVb651RaT/exec',
    vpaMain: 'mobileand@nyes',
    vpaQr: 'Q064772617@ybl',
    vpaAlt: 'mobileandmoreshop@ybl'
  });

  try { localStorage.removeItem('bdfl_api_url'); } catch (e) {}

  window.BDFL = {
    cfg: _CFG,
    user: null,
    data: { users: [], customers: [], allBorrowers: [], loans: [], payments: [], cashbook: [], tickets: [], gateways: [] },
    priyaLang: 'bn'
  };

  try {
    BDFL.user = JSON.parse(localStorage.getItem('bdfl_user') || 'null');
    BDFL.data = Object.assign(BDFL.data, JSON.parse(localStorage.getItem('bdfl_cache') || '{}'));
    BDFL.priyaLang = localStorage.getItem('bdfl_priya_lang') || 'bn';
  } catch (e) {}

  window.toast = function (msg) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(t._tid);
    t._tid = setTimeout(() => { t.style.display = 'none'; }, 2800);
  };

  window.fmtINR = function (n) {
    return '₹ ' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  };

  window.calcIncomeCardLimit = function (inc, override) {
    const ov = parseFloat(override);
    if (!isNaN(ov) && ov > 0) return ov;
    const v = parseFloat(inc) || 0;
    if (v <= 0) return 5000;
    let c = Math.round((v * 1.5) / 500) * 500;
    if (c < 5000) c = 5000;
    if (c > 50000) c = 50000;
    return c;
  };

  window.apiCall = async function (payload) {
    try {
      const res = await fetch(_CFG.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch (err) {
      toast('Connection error. Please check internet.');
      return { ok: false, error: err.message };
    }
  };

  window.getHomePageByRole = function (u) {
    if (!u) return 'index.html';
    const r = String(u.staff_role || 'CUSTOMER').toUpperCase();
    if (r === 'ADMIN') return 'admin-los.html';
    if (r === 'DEALER') return 'dealer.html';
    if (r === 'FIELD_OFFICER' || r === 'COLLECTION_AGENT') return 'field-officer.html';
    return 'home.html';
  };

  window.enforceAccess = function (allowedRoles) {
    const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (!allowedRoles || allowedRoles.includes('PUBLIC')) return true;
    if (!BDFL.user) {
      location.replace('login.html');
      return false;
    }
    const role = String(BDFL.user.staff_role || 'CUSTOMER').toUpperCase();
    if (!allowedRoles.includes(role)) {
      location.replace(getHomePageByRole(BDFL.user));
      return false;
    }
    return true;
  };

  window.logout = function () {
    localStorage.removeItem('bdfl_user');
    localStorage.removeItem('bdfl_cache');
    location.replace('index.html');
  };

  window.syncPortal = async function (onDone) {
    if (!BDFL.user) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    const res = await apiCall({ action: 'syncAll', uid: BDFL.user.uid });
    if (res && res.ok) {
      if (res.user) {
        BDFL.user = res.user;
        localStorage.setItem('bdfl_user', JSON.stringify(res.user));
      }
      BDFL.data = Object.assign(BDFL.data, res);
      try { localStorage.setItem('bdfl_cache', JSON.stringify(BDFL.data)); } catch (e) {}
    }
    evaluateOverdueBanner();
    if (typeof onDone === 'function') onDone();
  };

  window.evaluateOverdueBanner = function () {
    const bar = document.getElementById('global-overdue-bar');
    if (!bar || !BDFL.user || BDFL.user.staff_role !== 'CUSTOMER') return { hasOverdue: false, totalOv: 0, totalFine: 0, usedLimit: 0 };
    const loans = BDFL.data.loans || [];
    const pays = BDFL.data.payments || [];
    let hasOv = false, totOv = 0, totFine = 0, used = 0;

    loans.forEach(l => {
      const st = String(l.status || '').toUpperCase();
      if (st !== 'CLOSED' && st !== 'REJECTED') used += (parseFloat(l.principal) || 0);
      const ov = parseFloat(l.overdue_amt) || 0;
      const fn = parseFloat(l.fine_amt) || 0;
      if (st === 'OVERDUE' || st === 'BOUNCE' || ov > 0) {
        hasOv = true;
        totOv += (ov > 0 ? ov : (parseFloat(l.emi_amt) || 0));
        totFine += (fn > 0 ? fn : 500);
      }
    });
    if (pays.some(p => String(p.status).toUpperCase() === 'NOT_RECEIVED')) hasOv = true;

    if (hasOv) {
      bar.style.display = 'flex';
      const txt = document.getElementById('global-overdue-txt');
      if (txt) txt.textContent = `Overdue: ${fmtINR(totOv)} + Fine: ${fmtINR(totFine)} | Card Blocked`;
    } else {
      bar.style.display = 'none';
    }
    return { hasOverdue: hasOv, totalOv: totOv, totalFine: totFine, usedLimit: used };
  };

  window.renderShell = function () {
    const currentFile = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const homeHref = getHomePageByRole(BDFL.user);

    const hdrHtml = `
      <header class="hdr no-print">
        <a class="hdr-brand" href="${homeHref}">
          <span class="hdr-badge">BDFL</span>
          <div>
            <div class="hdr-title">BHARAT DIGITAL FINANCE LIMITED</div>
            <div class="hdr-sub">NBFC Core Lending &amp; Repayment Portal</div>
          </div>
        </a>
        <div class="hdr-actions">
          ${BDFL.user ? `<button class="hdr-pill" onclick="syncPortal(() => location.reload())">Refresh</button><button class="hdr-pill" onclick="logout()">Logout</button>` : `<a class="hdr-pill" href="login.html">Login</a>`}
        </div>
      </header>
      <div class="global-warn no-print" id="global-overdue-bar">
        <div>
          <strong style="font-size:12px;display:block;">&#9888; OVERDUE WARNING &bull; INSTACARD BLOCKED</strong>
          <span style="font-size:11px;" id="global-overdue-txt">Overdue dues detected. Clear now to unblock card.</span>
        </div>
        <a href="payment.html">PAY NOW</a>
      </div>
    `;

    let navHtml = '';
    if (BDFL.user) {
      const role = String(BDFL.user.staff_role || 'CUSTOMER').toUpperCase();
      let items = [];
      if (role === 'ADMIN') {
        items = [
          { href: 'admin-los.html', icon: '&#9889;', lbl: 'CreditForce' },
          { href: 'admin-loans.html', icon: '&#128179;', lbl: 'Loans/OCR' },
          { href: 'admin-approvals.html', icon: '&#128203;', lbl: 'Approvals' },
          { href: 'admin-cashbook.html', icon: '&#128181;', lbl: 'Cashbook' },
          { href: 'pay-link.html', icon: '&#128279;', lbl: 'Pay Link' }
        ];
      } else if (role === 'DEALER') {
        items = [
          { href: 'dealer.html', icon: '&#127978;', lbl: 'Dealer Desk' },
          { href: 'pay-link.html', icon: '&#128279;', lbl: 'Pay Link' },
          { href: 'qr.html', icon: '&#128241;', lbl: 'Branded QR' },
          { href: 'profile.html', icon: '&#128100;', lbl: 'Profile' },
          { href: 'terms.html', icon: '&#128220;', lbl: 'Terms' }
        ];
      } else if (role === 'FIELD_OFFICER' || role === 'COLLECTION_AGENT') {
        items = [
          { href: 'field-officer.html', icon: '&#128188;', lbl: 'FO Desk' },
          { href: 'recovery.html', icon: '&#128222;', lbl: 'Recovery' },
          { href: 'pay-link.html', icon: '&#128279;', lbl: 'Pay Link' },
          { href: 'qr.html', icon: '&#128241;', lbl: 'Branded QR' },
          { href: 'profile.html', icon: '&#128100;', lbl: 'Profile' }
        ];
      } else {
        items = [
          { href: 'home.html', icon: '&#127968;', lbl: 'Home' },
          { href: 'instacard.html', icon: '&#128179;', lbl: 'InstaCard' },
          { href: 'payment.html', icon: '&#8377;', lbl: 'Pay EMI' },
          { href: 'documents.html', icon: '&#128196;', lbl: 'Docs/NOC' },
          { href: 'profile.html', icon: '&#128100;', lbl: 'Profile' }
        ];
      }
      navHtml = `<nav class="bnav no-print">${items.map(it => `<a href="${it.href}" class="${currentFile === it.href ? 'active' : ''}"><span style="font-size:16px;">${it.icon}</span><span>${it.lbl}</span></a>`).join('')}</nav>`;
    }

    const priyaHtml = `
      <button id="priya-fab" class="no-print" onclick="togglePriya()"><span>&#129302;</span><span>Ask Priya AI</span></button>
      <div id="priya-drawer" class="no-print">
        <div class="priya-head">
          <div>
            <strong style="font-size:13px;">Priya &mdash; BDFL AI Assistant</strong>
            <div style="font-size:10px;color:#BAE6FD;">Multilingual NBFC Assistant</div>
          </div>
          <div style="display:flex;gap:5px;align-items:center;">
            <select id="priya-lang" onchange="setPriyaLang(this.value)" style="padding:3px 6px;border-radius:6px;font-size:11px;font-weight:700;">
              <option value="bn">বাংলা</option>
              <option value="hi">हिंदी</option>
              <option value="en">English</option>
            </select>
            <button onclick="togglePriya()" style="background:rgba(255,255,255,0.2);color:#fff;border:none;padding:3px 8px;border-radius:6px;font-weight:800;">&times;</button>
          </div>
        </div>
        <div class="priya-body" id="priya-log"></div>
        <div class="priya-chips" id="priya-chips"></div>
        <form class="priya-foot" onsubmit="sendPriya(event)">
          <input type="text" id="priya-inp" placeholder="Ask Priya in বাংলা / हिंदी / English..." />
          <button type="submit">Send</button>
        </form>
      </div>
    `;

    document.body.insertAdjacentHTML('afterbegin', hdrHtml);
    document.body.insertAdjacentHTML('beforeend', navHtml + priyaHtml);
    evaluateOverdueBanner();
  };

  // Priya AI Logic
  window.togglePriya = function () {
    const d = document.getElementById('priya-drawer');
    d.classList.toggle('open');
    if (d.classList.contains('open') && !d.dataset.init) {
      d.dataset.init = '1';
      initPriya();
    }
  };

  window.setPriyaLang = function (l) {
    BDFL.priyaLang = l;
    localStorage.setItem('bdfl_priya_lang', l);
    initPriya();
  };

  function initPriya() {
    const log = document.getElementById('priya-log');
    const chips = document.getElementById('priya-chips');
    const lang = BDFL.priyaLang;
    document.getElementById('priya-lang').value = lang;
    const name = BDFL.user ? BDFL.user.full_name : 'Guest';

    const greet = lang === 'bn'
      ? `নমস্কার <b>${name}</b>! আমি <b>প্রিয়া (Priya)</b>, BDFL AI অ্যাসিস্ট্যান্ট। লোন EMI, InstaCard লিমিট, বা NOC নিয়ে জিজ্ঞাসা করুন।`
      : (lang === 'hi'
        ? `नमस्कार <b>${name}</b>! मैं <b>प्रिया</b> हूँ। लोन EMI, InstaCard लिमिट या NOC के बारे में पूछें।`
        : `Hello <b>${name}</b>! I am <b>Priya</b>, your BDFL AI Assistant. Ask about EMI calculations, InstaCard limits, or NOC status.`);

    log.innerHTML = `<div class="p-msg bot">${greet}</div>`;
    const qList = [
      { lbl: '15000 Consumer EMI', q: '15000 emi 10 months' },
      { lbl: '10000 Daily (120d)', q: '10000 daily loan 120 days' },
      { lbl: 'My InstaCard & Loan', q: 'My active loan and card status' },
      { lbl: 'NOC Rule', q: 'When will I get NOC?' }
    ];
    chips.innerHTML = qList.map(c => `<button class="priya-chip" onclick="askPriya('${c.q}')">${c.lbl}</button>`).join('');
  }

  window.askPriya = function (q) {
    const log = document.getElementById('priya-log');
    log.innerHTML += `<div class="p-msg user">${q}</div>`;
    const s = q.toLowerCase();
    const lang = /[ঀ-৿]/.test(q) ? 'bn' : (/[ऀ-ॿ]/.test(q) ? 'hi' : BDFL.priyaLang);
    const numM = s.match(/(\d{4,6})/);
    const amt = numM ? parseFloat(numM[1]) : 10000;
    let reply = '';

    if (s.includes('120') || s.includes('daily') || s.includes('১২০')) {
      const intr = Math.round(amt * 0.20), tot = amt + intr, emi = Math.ceil(tot / 120);
      reply = lang === 'bn'
        ? `<b>₹${amt.toLocaleString('en-IN')} ডেইলি লোন (১২০ দিন):</b><br/>মোট সুদ (২০%): ₹${intr} | মোট প্রদেয়: <b>₹${tot}</b> | দৈনিক কিস্তি: <b>₹${emi}/দিন</b>`
        : `<b>₹${amt.toLocaleString('en-IN')} Daily Loan (120 Days):</b><br/>Interest (20%): ₹${intr} | Total Payable: <b>₹${tot}</b> | Daily EMI: <b>₹${emi}/day</b>`;
    } else if (s.includes('emi') || s.includes('consumer') || s.includes('কনজিউমার')) {
      const m = s.includes('6') ? 6 : (s.includes('8') ? 8 : (s.includes('12') ? 12 : 10));
      const intr = Math.round(amt * 0.01 * m), tot = amt + intr + 550 + 1450, emi = Math.ceil(tot / m);
      reply = lang === 'bn'
        ? `<b>₹${amt.toLocaleString('en-IN')} কনজিউমার লোন (${m} মাস):</b><br/>১% মাসিক সুদ: ₹${intr} + PF ₹৫৫০ + ক্রস-সেল ₹১,৪৫০<br/>মোট প্রদেয়: <b>₹${tot}</b> | মাসিক EMI: <b>₹${emi}/মাস</b>`
        : `<b>₹${amt.toLocaleString('en-IN')} Consumer Loan (${m} Months):</b><br/>1% Mo Interest: ₹${intr} + PF ₹550 + Cross-Sale ₹1,450<br/>Total Payable: <b>₹${tot}</b> | Monthly EMI: <b>₹${emi}/mo</b>`;
    } else if (s.includes('noc') || s.includes('এনওসি')) {
      reply = lang === 'bn'
        ? 'সম্পূর্ণ টাকা পরিশোধ করার পর লোনটি <b>CLOSED</b> মার্ক হলেই <b>Docs/NOC</b> পেজে আপনার NOC সার্টিফিকেট আনলক হবে।'
        : 'Once full repayment is verified and the loan is marked <b>CLOSED</b>, your zero-dues NOC unlocks automatically on the <b>Docs/NOC</b> page.';
    } else if (BDFL.user && BDFL.user.staff_role === 'CUSTOMER') {
      const lim = calcIncomeCardLimit(BDFL.user.monthly_income, BDFL.user.card_limit);
      reply = `<b>${BDFL.user.full_name}</b> (BDFL-${BDFL.user.uid}):<br/>InstaCard Limit: <b>${fmtINR(lim)}</b> | Loans: <b>${(BDFL.data.loans || []).length}</b>.`;
    } else {
      reply = lang === 'bn'
        ? 'জিজ্ঞাসা করুন: <b>"15000 emi 10 months"</b> অথবা <b>"10000 daily loan 120 days"</b>।'
        : 'Try asking: <b>"15000 emi 10 months"</b> or <b>"10000 daily loan 120 days"</b>.';
    }

    setTimeout(() => {
      log.innerHTML += `<div class="p-msg bot">${reply}</div>`;
      log.scrollTop = log.scrollHeight;
    }, 180);
  };

  window.sendPriya = function (e) {
    e.preventDefault();
    const inp = document.getElementById('priya-inp');
    if (!inp.value.trim()) return;
    const q = inp.value.trim();
    inp.value = '';
    askPriya(q);
  };
})();