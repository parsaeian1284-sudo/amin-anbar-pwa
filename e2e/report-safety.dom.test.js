const test=require('node:test');const assert=require('node:assert');const {seed,bootPage}=require('./harness');
test('گزارش ماهانه و کارتکس نرخ هر سطر را بعد از تغییر نرخ کالا حفظ می‌کنند',async()=>{
 const st=seed();st.items[0].m2PerCarton=1.6;st.settings.digits='en';
 st.waybills=[{id:'w1',no:'R1',kind:'sale',customer:'الف',colleague:'همکار',date:'2026-12-01',items:[{itemId:'i1',cartons:10,loaded:0,m2PerCarton:1.44,value:100}]},
 {id:'w2',no:'R2',kind:'sale',customer:'ب',colleague:'همکار',date:'2026-12-01',items:[{itemId:'i1',cartons:2,loaded:0,m2PerCarton:1.6,value:100}]}];
 st.returns=[{id:'ret',refNo:'R1',itemId:'i1',date:'2026-12-01',cartons:1,m2:1.44}];
 const {window:w}=await bootPage(st);const o=w.eval("(()=>{let k=jalaliYM('2026-12-01'); return monthlyOutgoing_(k.y,k.m)})()");
 assert.ok(Math.abs(o.m2-17.6)<1e-8);assert.ok(Math.abs(o.retM2-1.44)<1e-8);assert.equal(o.ret,1);
 const select=w.document.getElementById('kardexColleague');select.innerHTML='<option value="همکار">همکار</option>';select.value='همکار';w.renderKardex();
 const text=w.document.getElementById('kardexTable').textContent;assert.match(text,/17[.,٫]6/);
 const html=w.eval('buildReceiptHtml(state.waybills[0])'); assert.match(html,/14[.,٫]4/);
 const trip={lines:[{idx:0,itemId:'i1',cartons:5}],date:'2026-12-01'};const bill=w.eval('state.waybills[0]');bill.trips=[trip];
 assert.match(w.loadingReceiptHtml_(bill,trip),/7[.,٫]2/);w.close();
});

test('حذف از پنجره و آرشیو نیز مسیر امن اسناد وابسته را طی می‌کند',async()=>{
 const st=seed();st.returns=[{id:'ret',refNo:st.waybills[0].no,itemId:'i1',cartons:1,m2:1.44}];const {window:w}=await bootPage(st);
 const before=w.eval('state.items[0].stockM2');w.removeWaybillCompletely('w1');assert.equal(w.eval('state.waybills.length'),1);assert.equal(w.eval('state.items[0].stockM2'),before);w.close();
});

test('ثبت واردسازی پس از کاهش موجودی و شماره تکراری رد می‌شود',async()=>{
 const st=seed();st.items[0].stockM2=2;const {window:w}=await bootPage(st);
 w._impPlan=[{no:'IMP',customer:'الف',lines:[{itemId:'i1',cartons:10}]}];w.commitImport();
 assert.equal(w.eval('state.waybills.length'),1);assert.equal(w.eval('state.items[0].stockM2'),2);
 w._impPlan=[{no:st.waybills[0].no,customer:'الف',lines:[{itemId:'i1',cartons:1}]}];w.commitImport();
 assert.equal(w.eval('state.waybills.length'),1);assert.equal(w.eval('state.items[0].stockM2'),2);w.close();
});
test('سند بدون نرخ تاریخی در رسید و کارتکس هشدار دارد',async()=>{
 const st=seed();st.settings.digits='en';st.waybills[0].colleague='همکار';delete st.waybills[0].items[0].m2PerCarton;delete st.waybills[0].items[0].m2;
 const {window:w}=await bootPage(st);assert.match(w.eval('buildReceiptHtml(state.waybills[0])'),/نرخ تاریخی/);
 const select=w.document.getElementById('kardexColleague');select.innerHTML='<option value="همکار">همکار</option>';select.value='همکار';w.renderKardex();assert.match(w.document.getElementById('kardexTable').textContent,/نرخ تاریخی/);
 const t={lines:[{itemId:'i1',cartons:1}],date:'2026-12-01'}, bill=w.eval('state.waybills[0]');bill.trips=[t];assert.match(w.loadingReceiptHtml_(bill,t),/نرخ تاریخی/);w.close();
});
test('اکسل حواله و کارتکس متراژ ثبت‌شده را با نرخ جدید کالا جابه‌جا نمی‌کنند',async()=>{
 const st=seed();st.items[0].m2PerCarton=1.6;st.waybills[0].colleague='همکار';st.waybills[0].items=[{itemId:'i1',cartons:10,loaded:0,m2PerCarton:1.44}];
 const {window:w}=await bootPage(st);let rows;w.XLSX={utils:{json_to_sheet(x){rows=x;return{}},book_new(){return{}},book_append_sheet(){}},writeFile(){}};
 w.exportWaybillExcel('w1');assert.equal(rows[0]['متراژ'],14.4);
 const select=w.document.getElementById('kardexColleague');select.innerHTML='<option value="همکار">همکار</option>';select.value='همکار';w.exportKardexExcel();assert.equal(rows[0]['متراژ'],14.4);w.close();
});
test('چاپ کارتکس و شکستگی نرخ تاریخی را نمایش می‌دهد',async()=>{
 const st=seed();st.settings.digits='en';st.items[0].m2PerCarton=1.6;st.waybills[0].colleague='همکار';st.waybills[0].items=[{itemId:'i1',cartons:10,loaded:0,m2PerCarton:1.44}];
 const {window:w}=await bootPage(st);let printed='';w.printHtmlNow=html=>{printed=html};const select=w.document.getElementById('kardexColleague');select.innerHTML='<option value="همکار">همکار</option>';select.value='همکار';w.printKardex();assert.match(printed,/14[.,٫]4/);
 w.eval("state.waybills[0].kind='breakage'");w.prompt=()=> '2026-12';w.printBreakage();assert.match(printed,/14[.,٫]4/);w.close();
});
