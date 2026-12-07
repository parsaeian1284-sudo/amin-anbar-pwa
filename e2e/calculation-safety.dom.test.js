const test=require('node:test');const assert=require('node:assert');const {seed,bootPage}=require('./harness');

test('حذف حواله با نرخ ثبت‌شده حتی بعد از تغییر نرخ کالا',async()=>{
 const st=seed();st.items[0].stockM2=7.2;st.items[0].m2PerCarton=1.6;st.waybills[0].items=[{itemId:'i1',cartons:10,loaded:0,m2PerCarton:1.44}];
 const {window:w}=await bootPage(st);w.deleteWaybill('w1');assert.equal(w.eval('state.items[0].stockM2'),21.6);assert.equal(w.eval('state.waybills.length'),0);w.close();
});
test('سند قدیمی بدون نرخ: هشدار قبل از محاسبه با نرخ فعلی و انصراف بدون تغییر',async()=>{
 const st=seed();st.waybills[0].items=[{itemId:'i1',cartons:4,loaded:0}];let asked='';
 const {window:w}=await bootPage(st,{beforeParse(w){w.confirm=msg=>{asked=msg;return false}}});w.deleteWaybill('w1');
 assert.match(asked,/نرخ تاریخی/);assert.equal(w.eval('state.waybills.length'),1);assert.equal(w.eval('state.items[0].stockM2'),21.6);w.close();
});
test('ثبت حواله جدید نرخ زمان ثبت را ذخیره می‌کند',async()=>{
 const st=seed({waybills:[]});const {window:w}=await bootPage(st);
 w.document.getElementById('wbNo').value='NEW';w.document.getElementById('wbCustomer').value='مشتری';
 if(!w.document.querySelector('#wbItems .item-row'))w.addWaybillItemRow();const row=w.document.querySelector('#wbItems .item-row');
 row.querySelector('.wb-item-select').value=w.itemLabel(st.items[0]);row.querySelector('.wb-item-cartons').value='10';w.saveWaybill();
 assert.equal(w.eval('state.waybills[0].items[0].m2PerCarton'),1.44);assert.equal(w.eval('state.items[0].stockM2'),7.2);
 w.eval('state.items[0].m2PerCarton=1.6');w.deleteWaybill(w.eval('state.waybills[0].id'));assert.equal(w.eval('state.items[0].stockM2'),21.6);w.close();
});
test('ویرایش ابتدا موجودی را با نرخ تاریخی برمی‌گرداند و نرخ جدید را ذخیره می‌کند',async()=>{
 const st=seed();st.items[0].stockM2=7.2;st.items[0].m2PerCarton=1.6;st.waybills[0].items=[{itemId:'i1',cartons:10,loaded:0,m2PerCarton:1.44}];
 const {window:w}=await bootPage(st);w.editWaybillLines('w1');w.document.querySelector('.wl-c').value='5';w.document.querySelector('#wlSave').click();
 assert.equal(w.eval('state.items[0].stockM2'),13.6);assert.equal(w.eval('state.waybills[0].items[0].m2PerCarton'),1.6);w.close();
});
test('حواله واردشده از فایل نرخ زمان ثبت را حفظ می‌کند',async()=>{
 const st=seed({waybills:[]});const {window:w}=await bootPage(st);w._impPlan=[{no:'IMP',customer:'مشتری',lines:[{itemId:'i1',cartons:10,loaded:0}]}];
 w.commitImport();assert.equal(w.eval('state.waybills[0].items[0].m2PerCarton'),1.44);assert.equal(w.eval('state.items[0].stockM2'),7.2);
 w.eval('state.items[0].m2PerCarton=1.6');w.deleteWaybill(w.eval('state.waybills[0].id'));assert.equal(w.eval('state.items[0].stockM2'),21.6);w.close();
});
test('برگشتی جدید نرخ ثبت خود را برای حذف بعدی حفظ می‌کند',async()=>{
 const st=seed();st.items[0].stockM2=0;const {window:w}=await bootPage(st);
 w.openReturn('w1');w.document.querySelector('input[data-item-id]').value='2';w.document.querySelector('#rtSave').click();
 assert.equal(w.eval('state.waybills[0].items[0].m2PerCarton'),1.44);assert.equal(w.eval('state.items[0].stockM2'),2.88);
 w.eval('state.items[0].m2PerCarton=1.6');w.deleteWaybill(w.eval('state.waybills[0].id'));assert.equal(w.eval('state.items[0].stockM2'),0);w.close();
});
