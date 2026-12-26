const test = require('node:test');
const assert = require('node:assert');
const { seed, bootPage, stopSoon } = require('./harness');
test.after(stopSoon);
function richSeed(){
  const s=seed();
  s.items[0].location='A2'; s.items[0].cellStock={A2:s.items[0].stockM2}; s.items[0].brand='امین';
  s.items.push({id:'i9',code:'KV9',name:'کویر',size:'60×60',grade:'1',brand:'امین',stockM2:72,m2PerCarton:1.44,valuePerM2:1000,location:''});
  s.cash=[{id:'c1',date:new Date().toISOString().slice(0,10),type:'in-other',amount:123000,note:'تست'}];
  s.book={customers:{رضایی:{phone:'09131112233'}},drivers:{},colleagues:{}};
  return s;
}
test('MOBO به همه بخش‌ها می‌رود و دکمه سریع همه قسمت‌ها هست', async () => {
  const {window,errors}=await bootPage(richSeed()); const doc=window.document;
  window.AminAssistant.open();
  const chips=[...doc.querySelectorAll('#aiChips .ai-chip')].map(x=>x.textContent);
  for(const label of ['صندوق','دفترچه تلفن','نقشه و جایگاه','جایگاه‌های خالی','تنظیمات','اسکنر']) assert.ok(chips.includes(label),label);
  window.AminAssistant.ask('برو به صندوق');
  assert.ok(doc.getElementById('tab-more').classList.contains('active'));
  assert.strictEqual(doc.getElementById('more-cash').style.display,'block');
  window.AminAssistant.ask('برو به تنظیمات');
  assert.ok(doc.getElementById('tab-settings').classList.contains('active'));
  window.AminAssistant.ask('صندوق امروز چقدره');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('موجودی صندوق'));
  window.AminAssistant.ask('شماره مشتری رضایی چیه');
  assert.ok(doc.getElementById('aiMsgs').textContent.replace(/[\s۰-۹]/g,function(c){return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)>=0?String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)):'';}).includes('09131112233'));
  assert.deepStrictEqual(errors.filter(e=>!/HTMLMediaElement/.test(e)),[]);
});
test('جایگاه خالی واضح است و چیدن فقط با تأیید پارسا ثبت می‌شود', async () => {
  const {window,errors}=await bootPage(richSeed()); const doc=window.document;
  window.AminAssistant.open();
  window.AminAssistant.ask('جایگاه‌های خالی کدومان');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('جایگاه کاملاً خالی'));
  window.AminAssistant.ask('برو به نقشه انبار');
  assert.ok(doc.querySelector('#whMapBox [data-empty="1"]'));
  assert.ok(doc.getElementById('whMapBox').textContent.includes('خالی'));
  assert.ok(doc.querySelector('#whMapBox [data-empty="1"] rect[stroke-dasharray]'));
  window.AminAssistant.ask('کویر رو کجا بذارم');
  assert.ok(doc.getElementById('aiMsgs').textContent.includes('بهترین جایگاه برای کویر'));
  window.AminAssistant.ask('کویر رو بذار جایگاه BR3');
  assert.strictEqual(window.eval('state.items.find(i=>i.id==="i9").location'),'','قبل از تأیید نباید ثبت شود');
  const btn=doc.querySelector('#aiMsgs button[data-action="placement-confirm"][data-id="i9"][data-code="BR3"]');
  assert.ok(btn); btn.click();
  assert.strictEqual(window.eval('state.items.find(i=>i.id==="i9").location'),'BR3');
  assert.deepStrictEqual(errors.filter(e=>!/HTMLMediaElement/.test(e)),[]);
});
