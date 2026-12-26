const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const A = require(path.join(__dirname, '..', 'lib', 'assistant.js'));
const TODAY = '2026-12-26';
const STATE = {
  items: [
    { id:'i1', code:'AM1', name:'آبادیس', size:'60×60', brand:'امین', stockM2:100, location:'A2', cellStock:{A2:100} },
    { id:'i2', code:'AM2', name:'مهتاب', size:'60×60', brand:'امین', stockM2:50, location:'A3', cellStock:{A3:50} },
    { id:'i3', code:'KV9', name:'کویر', size:'60×120', brand:'حافظ', stockM2:80, location:'' }
  ],
  waybills:[{id:'w1',no:'101',customer:'رضایی',phone:'09131112233',date:TODAY,items:[{itemId:'i1',name:'آبادیس',cartons:10,loaded:4,m2PerCarton:1.44,valuePerM2:1000}]}],
  incomings:[{id:'n1',no:'55',supplier:'امین',date:TODAY,items:[{cartons:20,m2PerCarton:1.44}]}],
  cash:[{date:TODAY,type:'in-barbari',amount:500000,note:'باربری'},{date:TODAY,type:'out-breakfast',amount:100000,note:'صبحانه'}],
  returns:[{date:TODAY,cartons:2}], shifts:[{date:TODAY,keeper:'پارسا',tin:'08:00',tout:'16:00',loads:3}],
  payments:[{customer:'رضایی',amount:5000,date:TODAY}],
  book:{customers:{رضایی:{phone:'09131112233'}},drivers:{},colleagues:{}}
};
test('ناوبری صوتی به همه بخش‌های اصلی و زیربخش‌های بیشتر', () => {
  const cases = {
    'برو به موجودی':'inventory','برو به حواله ورودی':'incoming','برو به فرم حواله خروجی':'newwaybill',
    'برو به بارگیری':'loading','برو به فهرست حواله ها':'waybills','برو به کارتکس':'kardex',
    'برو به گزارش روزانه':'daily','برو به دفتر حساب':'ledger','برو به مغایرت':'recon','برو به صندوق':'cash',
    'برو به ساعت کار':'shift','برو به دفترچه تلفن':'book','برو به وارد کردن حواله':'import',
    'برو به طرح های انتخابی':'pick','برو به مشخصات سایزها':'sizeref','برو به گزارش ماهانه':'monthly',
    'برو به نقشه انبار':'whmap','برو به برگشتی':'returns','برو به گزارش شکستگی':'breakage',
    'برو به تنظیمات':'settings','اسکنر رو باز کن':'scanner','برو به گردش موجودی':'movements','برو به بیشتر':'more'
  };
  for (const [q, section] of Object.entries(cases)) {
    const c=A.parseCommand(q); assert.strictEqual(c.intent,'navigate',q); assert.strictEqual(c.section,section,q);
  }
});
test('پرسش محلی صندوق، بارگیری، رسید، برگشتی، شیفت، دفتر حساب و دفترچه', () => {
  const cash=A.computeDataQa(STATE,A.parseCommand('صندوق امروز چقدره'),TODAY);
  assert.strictEqual(Object.fromEntries(cash.lines.map(x=>[x.label,x.value]))['موجودی صندوق تا امروز'],400000);
  const load=A.computeDataQa(STATE,A.parseCommand('چند حواله منتظر بارگیریه'),TODAY);
  assert.strictEqual(load.lines[1].value,6);
  assert.ok(A.computeDataQa(STATE,A.parseCommand('آخرین رسید چیه'),TODAY).lines[2].value.includes('55'));
  assert.strictEqual(A.computeDataQa(STATE,A.parseCommand('برگشتی امروز چقدره'),TODAY).lines[1].value,2);
  assert.ok(A.computeDataQa(STATE,A.parseCommand('ساعت کار امروز چطوره'),TODAY).lines[0].value.includes('08:00'));
  assert.ok(A.computeDataQa(STATE,A.parseCommand('دفتر حساب چقدر مانده داره'),TODAY).title.includes('دفتر حساب'));
  assert.strictEqual(A.computeDataQa(STATE,A.parseCommand('دفترچه چند شماره داره'),TODAY).lines[0].value,1);
  assert.deepStrictEqual(A.parseCommand('شماره مشتری رضایی چیه'),{intent:'phone_lookup',query:'رضایی',raw:'شماره مشتری رضایی چیه'});
});
test('جایگاه خالی و پیشنهاد نزدیک برند/سایز و ورودی', () => {
  const wh=A.warehouseCells(STATE);
  assert.strictEqual(wh.cells.length,60); assert.strictEqual(wh.empty.length,58); assert.strictEqual(wh.unplaced.length,1);
  assert.deepStrictEqual(A.parseLocationCells('BR ۳ + A-4'),['BR3','A4']);
  const sug=A.suggestPlacement(STATE,STATE.items[2],3);
  assert.ok(sug[0].empty); assert.ok(['A1','A4','BR2','BR3','BL2','BL3'].includes(sug[0].code),sug[0].code);
  assert.strictEqual(A.parseCommand('جایگاه‌های خالی کدومان').intent,'location_empty');
  assert.strictEqual(A.parseCommand('کویر رو کجا بذارم').intent,'placement_suggest');
  const prep=A.parseCommand('کویر رو بذار جایگاه BR 3');
  assert.strictEqual(prep.intent,'placement_prepare'); assert.strictEqual(prep.code,'BR3');
});
