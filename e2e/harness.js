/* ============================================================
   داربست تست انتها-به-انتها: index.html واقعی + app.js/addons.js واقعی
   در jsdom اجرا می‌شود (بدون شبکه). مخصوص مخزن «انبار امین».
   ============================================================ */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole, requestInterceptor } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const MIME = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

const localResources = {
  interceptors: [
    requestInterceptor(request => {
      try {
        const u = new URL(request.url);
        if (u.origin === 'http://localhost') {
          const p = path.join(ROOT, decodeURIComponent(u.pathname));
          if (fs.existsSync(p) && fs.statSync(p).isFile()) {
            return new Response(fs.readFileSync(p), { headers: { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' } });
          }
        }
      } catch (e) {}
      return new Response('', { headers: { 'Content-Type': 'application/javascript' } });
    })
  ]
};

const ITEM = {
  id: 'i1', code: 'AM1', name: 'آبادیس', size: '60×60', grade: '1', grade2: '1',
  stockM2: 21.6, m2PerCarton: 1.44, valuePerM2: 250000, weightPerCarton: 22, place: 'سالن A'
};

function seed(extra = {}) {
  return Object.assign({
    items: [{ ...ITEM }],
    waybills: [{
      id: 'w1', no: 'WB-101', customer: 'آقای رضایی', city: 'یزد', date: '2026-12-01', preparer: 'انباردار',
      items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 4, m2PerCarton: 1.44, m2: 5.76, rate: 1.44, valuePerM2: 250000, loaded: 0, value: 0 }]
    }],
    incomings: [{
      id: 'in1', no: 'IN-55', supplier: 'کاشی امین', date: '2026-11-28', preparer: 'انباردار',
      items: [{ itemId: 'i1', name: 'آبادیس', size: '60×60', cartons: 10, m2: 14.4, m2PerCarton: 1.44 }]
    }],
    stockMovements: [], returns: [], drivers: [],
    settings: { preparer: 'انباردار', address: 'انبار امین', minStock: {}, insPct: 0 }
  }, extra);
}

async function bootPage(seedState, opts = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));

  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), {
    runScripts: 'dangerously',
    resources: localResources,
    pretendToBeVisual: false,
    url: 'http://localhost/',
    virtualConsole: vc,
    beforeParse(window) {
      window.HTMLCanvasElement.prototype.getContext = () => ({
        clearRect(){}, fillRect(){}, drawImage(){}, beginPath(){}, moveTo(){}, lineTo(){},
        stroke(){}, fill(){}, measureText(){ return { width: 10 }; }, fillText(){},
        save(){}, restore(){}, translate(){}, rotate(){}, scale(){}, setTransform(){}
      });
      window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
      window.requestIdleCallback = fn => { try { fn({ timeRemaining: () => 5 }); } catch (e) {} return 0; };
      window.matchMedia = () => ({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
      window.confirm = () => true;
      window.prompt = () => null;
      window.alert = () => {};
      window.console.error = () => {};
      window.console.log = () => {};
      window.setInterval = () => 0;
      window.clearInterval = () => {};
      window.requestAnimationFrame = () => 0;
      if (seedState) window.localStorage.setItem('amin_v4', JSON.stringify(seedState));
      if (opts.beforeParse) opts.beforeParse(window);
    }
  });

  await new Promise(resolve => {
    if (dom.window.document.readyState === 'complete') return resolve();
    dom.window.addEventListener('load', () => resolve());
    setTimeout(resolve, 3000);
  });
  return { window: dom.window, errors };
}

// متن دیده‌شده‌ی صفحه (بدون ورودی‌ها و اسکریپت‌ها)
function visibleText(window) {
  const parts = [];
  const walk = node => {
    if (node.nodeType === 3) { parts.push(node.nodeValue); return; }
    if (node.nodeType !== 1) return;
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|SELECT|OPTION)$/.test(node.tagName)) return;
    if (node.style && node.style.display === 'none') return;
    Array.from(node.childNodes).forEach(walk);
  };
  walk(window.document.body);
  return parts.join(' ');
}

function stopSoon() { setTimeout(() => process.exit(0), 50); }

module.exports = { ROOT, ITEM, seed, bootPage, visibleText, stopSoon, FA_DIGIT: /[۰-۹٠-٩]/ };
