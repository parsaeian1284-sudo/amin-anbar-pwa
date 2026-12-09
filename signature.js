/* Signature UI layer: visual changes only, no cloud writes or stock mutations. */
(function(){
'use strict';
const body=document.body;body.classList.add('signature-ui');
const stored=localStorage.getItem('amin_signature_theme');if(stored)body.classList.toggle('theme-dark',stored==='night');
body.classList.remove('emerald');
const themeGuard=new MutationObserver(()=>{if(body.classList.contains('emerald'))body.classList.remove('emerald');updateThemeLabel()});themeGuard.observe(body,{attributes:true,attributeFilter:['class']});
function syncFont(){const f=state.settings.font||{};body.style.setProperty('--sig-font',f.family||'Estedad, Vazirmatn, Tahoma, sans-serif');}
const oldFont=window.applyFont;window.applyFont=function(){const r=oldFont.apply(this,arguments);syncFont();return r};syncFont();
function ensureFonts(){['setFontFamily','setTblFam'].forEach(id=>{const s=document.getElementById(id);if(s&&!Array.from(s.options).some(o=>o.value.startsWith('Estedad'))){const o=new Option('Estedad — استعداد','Estedad, Vazirmatn, Tahoma, sans-serif');s.add(o,0);const fam=id==='setFontFamily'?state.settings.font?.family:state.settings.tbl?.family;if(fam?.startsWith('Estedad')||id==='setFontFamily'&&!fam)s.value=o.value}}); }ensureFonts();
window.toggleTheme=function(){const night=!body.classList.contains('theme-dark');body.classList.toggle('theme-dark',night);body.classList.remove('emerald');localStorage.setItem('themeDark',night?'1':'0');localStorage.setItem('amin_signature_theme',night?'night':'day');updateThemeLabel()};
function updateThemeLabel(){const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=body.classList.contains('theme-dark')?'#080808':'#edf0f1';const b=document.getElementById('themeBtn');if(b)b.textContent=body.classList.contains('theme-dark')?'تم فعلی: Obsidian — تغییر به روز':'تم فعلی: Ink & Stone — تغییر به شب'}updateThemeLabel();
// Disable legacy automatic/accent themes in this visual edition; keep old preference values untouched.
window.toggleAccent=function(){window.toggleTheme()};
const head=document.querySelector('.header-title h1');if(head)head.textContent='AMIN';const sub=document.querySelector('.header-title p');if(sub)sub.textContent='INVENTORY STUDIO / PRECISION IN EVERY DETAIL';
const brand=document.createElement('div');brand.className='signature-nav-brand';brand.innerHTML='AMIN<small>INVENTORY STUDIO</small>';body.appendChild(brand);
const wm=document.createElement('div');wm.className='signature-watermark';wm.setAttribute('aria-hidden','true');wm.textContent='AMIN';body.appendChild(wm);
const menu=document.createElement('button');menu.id='signature-menu';menu.type='button';menu.textContent='☰';menu.setAttribute('aria-label','باز کردن منوی بخش‌ها');menu.setAttribute('aria-expanded','false');body.appendChild(menu);
const shade=document.createElement('button');shade.type='button';shade.className='signature-drawer-shade';shade.setAttribute('aria-label','بستن منو');shade.tabIndex=-1;body.appendChild(shade);
function close(){body.classList.remove('signature-drawer');menu.setAttribute('aria-expanded','false')}menu.onclick=()=>{const open=body.classList.toggle('signature-drawer');menu.setAttribute('aria-expanded',String(open));if(open)document.querySelector('.bottom-nav button')?.focus()};shade.onclick=()=>{close();menu.focus()};document.querySelectorAll('.bottom-nav button').forEach(b=>b.addEventListener('click',close));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&body.classList.contains('signature-drawer')){close();menu.focus()}});
const badge='<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 3 28 10v12L16 29 4 22V10L16 3Z" stroke="currentColor" stroke-width="1.2"/><path d="m10 21 6-12 6 12M12.5 17h7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="25" cy="7" r="3" fill="currentColor"/><path d="M25 5.5v3M23.5 7h3" stroke="var(--sig-accent)" stroke-width=".8"/></svg><span>دستیار</span>';
function assistantIcon(){const f=document.getElementById('aiFab');if(f&&!f.dataset.signature){f.dataset.signature='1';f.innerHTML=badge;f.title='AMIN Assist — دستیار انبار'}}assistantIcon();const mo=new MutationObserver(()=>{assistantIcon();ensureFonts()});mo.observe(body,{childList:true,subtree:true});
// Shared document stylesheet for native print and existing HTML-to-PDF/image paths.
const docCSS=`
.amin-document{direction:rtl;background:#fff!important;color:#172b35!important;padding:7mm!important;box-sizing:border-box;font-size:12px;line-height:1.8}
.amin-document *,#receipt .amin-document *{box-shadow:none!important;text-shadow:none!important}
.amin-document .lh,#receipt .amin-document .lh{background:#fff!important;color:#203e4f!important;border-radius:0!important;border:0!important;border-bottom:2px solid #375768!important;padding:8px 0 15px!important;break-inside:avoid}
.amin-document .lh *,#receipt .amin-document .lh *{color:#203e4f!important;background:transparent!important}
.amin-document table,#receipt .amin-document table{width:100%!important;border-collapse:collapse!important;table-layout:auto!important;background:#fff!important;color:#172b35!important;margin:12px 0!important;font-variant-numeric:tabular-nums}
.amin-document table th,.amin-document table td,#receipt .amin-document table th,#receipt .amin-document table td{border:1px solid #c5cdd1!important;padding:7px 6px!important;line-height:1.7!important;color:#172b35!important;background:#fff!important;overflow-wrap:anywhere}
.amin-document table thead th,.amin-document table th,#receipt .amin-document table thead th,#receipt .amin-document table th{background:#edf1f3!important;color:#203e4f!important;font-weight:700!important;border-bottom:1.5px solid #81949e!important}
.amin-document thead{display:table-header-group}.amin-document tfoot{display:table-row-group}.amin-document tr{break-inside:avoid;page-break-inside:avoid}
.amin-document .dband,.amin-document .dband *,#receipt .amin-document .dband,#receipt .amin-document .dband *{background:#fff!important;color:#203e4f!important;border-color:#9eacb3!important}
.amin-document .dsize,.amin-document .dsize td,#receipt .amin-document .dsize,#receipt .amin-document .dsize td{background:#f2f4f5!important;color:#203e4f!important;font-weight:700!important}
.amin-document .dhead th,.amin-document .dhead td,#receipt .amin-document .dhead th,#receipt .amin-document .dhead td{background:#edf1f3!important;color:#203e4f!important}
.amin-document img.wm,#receipt .amin-document img.wm{opacity:.035!important}
.amin-document .amin-document{padding:0!important}.amin-doc-brand{direction:ltr;text-align:left;font:18px Georgia,serif!important;letter-spacing:4px;color:#355362!important;border-bottom:1px solid #d8dfe2;padding-bottom:9px;margin-bottom:15px}.amin-doc-brand small{display:block;font:6px Arial!important;letter-spacing:2px;color:#617983;margin-top:5px}
@media print{@page{size:A4;margin:10mm}.amin-document{padding:0!important}.amin-document *{-webkit-print-color-adjust:exact;print-color-adjust:exact}#receipt .amin-document{width:100%!important}#receipt .amin-document table{font-size:11px!important}}`;
function decorate(html){if(String(html).includes('data-amin-document'))return html;return '<style>'+docCSS+'</style><section class="amin-document" data-amin-document="true"><div class="amin-doc-brand">AMIN<small>WAREHOUSE / OFFICIAL DOCUMENT</small></div>'+html+'</section>'}
window.aminDecorateDocument=decorate;
const print=window.printHtmlNow;window.printHtmlNow=function(html){return print.call(this,decorate(html))};
const pdf=window.generatePDF;window.generatePDF=function(html){const args=Array.from(arguments);args[0]=decorate(html);return pdf.apply(this,args)};
const jpeg=window.renderHtmlToJpeg_;window.renderHtmlToJpeg_=function(html){const args=Array.from(arguments);args[0]=decorate(html);return jpeg.apply(this,args)};
// Native preview receives print styling too; existing data builders are unchanged.
const ds=document.createElement('style');ds.id='signature-doc-style';ds.textContent=docCSS;document.head.appendChild(ds);
})();
