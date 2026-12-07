/* ============================================================
   بازرسی کنتراست با مرورگر واقعی (اختیاری)
   رنگ محاسبه‌شده‌ی هر عنصر متنی را از موتور مرورگر می‌خواند و
   با پیکسل‌های واقعیِ رندرشده می‌سنجد — دقیق‌ترین روش.
   نیازمندی: npm i puppeteer    (در devDependencies نیست تا نصب برنامه سنگین نشود)
   اجرا:
     1) python3 -m http.server 8124    (در ریشه‌ی مخزن)
     2) node tools/browser-contrast-audit.js
   ============================================================ */
const p = require('puppeteer');
const fs = require('fs');
const { PNG } = require('pngjs');
function lumf(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);}
function lum(c){return 0.2126*lumf(c.r)+0.7152*lumf(c.g)+0.0722*lumf(c.b);}
function ratio(a,b){const l1=lum(a),l2=lum(b);return +(((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2));}
function parse(c){const m=/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(c);if(!m)return null;return{r:+m[1],g:+m[2],b:+m[3]};}

const COLLECT = () => {
  function parse(c){const m=/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(c);if(!m)return null;return{r:+m[1],g:+m[2],b:+m[3]};}
  const out=[];
  document.querySelectorAll('body *').forEach(el=>{
    if(['SCRIPT','STYLE','NOSCRIPT','SVG','PATH'].includes(el.tagName))return;
    const own=Array.from(el.childNodes).filter(n=>n.nodeType===3&&n.textContent.trim().length>1);
    if(!own.length)return;
    const cs=getComputedStyle(el);
    if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0)return;
    const r=el.getBoundingClientRect();
    if(r.width<6||r.height<6)return;
    if(r.top<0||r.left<0||r.bottom>innerHeight||r.right>innerWidth)return; // فقط کاملاً داخل کادر دید
    const fg=parse(cs.color); if(!fg)return;
    out.push({x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),fg,
      size:Math.round(parseFloat(cs.fontSize)),bold:+cs.fontWeight>=600,
      cls:(el.className||'').toString().slice(0,36),tag:el.tagName.toLowerCase(),
      text:own.map(n=>n.textContent.trim()).join(' ').slice(0,42)});
  });
  return out;
};

(async()=>{
  const b=await p.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
  const pg=await b.newPage();
  await pg.setViewport({width:430,height:900,deviceScaleFactor:1});
  await pg.goto('http://127.0.0.1:8124/index.html',{waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,1200));
  const all={dark:[],light:[]};
  for(const theme of ['dark','light']){
    await pg.evaluate(t=>{document.body.classList.toggle('theme-dark',t==='dark');window.scrollTo(0,0);},theme);
    await new Promise(r=>setTimeout(r,400));
    const height=await pg.evaluate(()=>document.documentElement.scrollHeight);
    for(let y=0;y<height;y+=700){
      await pg.evaluate(yy=>window.scrollTo(0,yy),y);
      await new Promise(r=>setTimeout(r,250));
      const items=await pg.evaluate(COLLECT);
      if(!items.length) continue;
      const buf=await pg.screenshot();
      const png=PNG.sync.read(buf);
      const px=(x,yy)=>{const i=(png.width*yy+x)<<2;return{r:png.data[i],g:png.data[i+1],b:png.data[i+2]};};
      for(const it of items){
        const hist=new Map();
        const x0=Math.max(0,it.x+1),y0=Math.max(0,it.y+1);
        const x1=Math.min(png.width-1,it.x+it.w-1),y1=Math.min(png.height-1,it.y+it.h-1);
        if(x1<=x0||y1<=y0)continue;
        for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++){const c=px(xx,yy);const k=`${c.r},${c.g},${c.b}`;hist.set(k,(hist.get(k)||0)+1);}
        const top=[...hist.entries()].sort((a,b2)=>b2[1]-a[1]);
        // پس‌زمینه = رنگی که با رنگ متن تفاوت محسوس دارد و بیشترین فراوانی را دارد
        let bg=null;
        for(const [k,n] of top){const c={r:+k.split(',')[0],g:+k.split(',')[1],b:+k.split(',')[2]};
          if(Math.abs(c.r-it.fg.r)+Math.abs(c.g-it.fg.g)+Math.abs(c.b-it.fg.b)>60){bg=c;break;}}
        if(!bg){const k=top[0][0].split(',').map(Number);bg={r:k[0],g:k[1],b:k[2]};}
        all[theme].push({...it,bg,ratio:ratio(it.fg,bg)});
      }
    }
  }
  for(const theme of ['dark','light']){
    const seen=new Set();
    const bad=all[theme].filter(x=>x.ratio<4.5).filter(x=>{const k=x.cls+x.text+x.ratio;if(seen.has(k))return false;seen.add(k);return true;});
    console.log(`\n=== تم ${theme} === نمونه‌های متنی: ${all[theme].length} — زیر 4.5: ${bad.length}`);
    bad.sort((a,b2)=>a.ratio-b2.ratio).slice(0,20).forEach(x=>
      console.log(`  ${String(x.ratio).padStart(5)}  <${x.tag}.${x.cls}> ${x.size}px «${x.text}»  rgb(${x.fg.r},${x.fg.g},${x.fg.b}) روی rgb(${x.bg.r},${x.bg.g},${x.bg.b})`));
  }
  await b.close();
})();
