import {all,put,remove,atomic,uid} from './db.js?v=operational-normalization-2';
import {devicePurchaseAccess} from './device-pairing.js?v=purchase-access-1';
const $=s=>document.querySelector(s), rp=n=>'Rp '+Number(n||0).toLocaleString('id-ID'), stamp=()=>new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}), today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function dbSafe(value){
 if(typeof Node!=='undefined'&&value instanceof Node){
  if(value instanceof HTMLSelectElement||value instanceof HTMLInputElement||value instanceof HTMLTextAreaElement)return value.value;
  return null;
 }
 if(Array.isArray(value))return value.map(dbSafe);
 if(value&&typeof value==='object'){
  const out={};
  for(const [key,item] of Object.entries(value))out[key]=dbSafe(item);
  return out;
 }
 return value;
}
function modal(title,body,save){const w=document.createElement('div');w.className='modal-backdrop';w.innerHTML='<section class="modal"><h2>'+title+'</h2>'+body+'<div class="modal-actions"><button class="secondary" id="cancel">Batal</button><button class="primary" id="save">Simpan</button></div><p class="error" id="err"></p></section>';document.body.append(w);w.querySelector('#cancel').onclick=()=>w.remove();w.querySelector('#save').onclick=async()=>{try{await save();w.remove();}catch(e){w.querySelector('#err').textContent=e.message||'Gagal menyimpan';}};}
const field=(id,label,value='',type='text')=>'<div class="field"><label>'+label+'</label><input id="'+id+'" type="'+type+'" value="'+esc(value)+'"></div>';
export async function mountPurchasing(root,user){
 if(user?.role==='cashier'){
  let allowed=false;
  try{allowed=await devicePurchaseAccess();}catch(error){root.innerHTML='<section class="panel">Tidak dapat memverifikasi izin Pembelian & Utang. Periksa koneksi lalu muat ulang. '+esc(error.message)+'</section>';return;}
  if(!allowed){root.innerHTML='<section class="panel">Akses menu Pembelian & Utang belum diberikan oleh Owner.</section>';return;}
 }
 let suppliers=await all('suppliers'),products=await all('products'),purchases=await all('purchases'),payables=await all('payables'),payments=await all('supplierPayments'),movements=await all('movements'),transactions=await all('transactions');
 const overdue=payables.filter(x=>x.status!=='paid'&&x.dueDate&&x.dueDate<=new Date(Date.now()+3*86400000).toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}));
 const sales=transactions.filter(x=>x.status==='paid'),salesTotal=sales.reduce((a,x)=>a+Number(x.total||0),0),cogs=sales.reduce((a,x)=>a+(x.items||[]).reduce((b,i)=>b+Number(i.cost||0)*Number(i.qty||0),0),0),gross=salesTotal-cogs;
 root.innerHTML='<h1>Pembelian & Utang Usaha</h1><p class="sub">Penerimaan barang, perhitungan HPP, dan pengendalian jatuh tempo supplier</p><div class="grid"><div class="stat"><span>Faktur Pembelian</span><strong>'+purchases.length+'</strong></div><div class="stat"><span>Utang Belum Lunas</span><strong>'+rp(payables.filter(x=>x.status!=='paid').reduce((a,x)=>a+x.balance,0))+'</strong></div><div class="stat"><span>Tagihan Perlu Perhatian</span><strong style="color:var(--bad)">'+overdue.length+'</strong></div><div class="stat"><span>Supplier Terdaftar</span><strong>'+suppliers.length+'</strong></div></div><section class="panel"><h3>Ringkasan Laba Kotor Penjualan Tercatat</h3><div class="grid"><div class="stat"><span>Penjualan</span><strong>'+rp(salesTotal)+'</strong></div><div class="stat"><span>HPP Barang Terjual</span><strong>'+rp(cogs)+'</strong></div><div class="stat"><span>Laba Kotor</span><strong>'+rp(gross)+'</strong></div></div><p class="muted">HPP dihitung dari snapshot biaya pada transaksi. Transaksi lama sebelum pencatatan HPP dapat belum tercakup.</p></section><div class="actions" style="margin-top:18px"><button class="primary" id="newPurchase">＋ Faktur Pembelian</button><button class="secondary" id="newSupplier">＋ Supplier</button></div><section class="panel"><div class="panel-head"><h3>Pengingat jatuh tempo (≤ 3 hari / terlambat)</h3><span class="pill" style="background:#fff0f1;color:#d64b58">'+overdue.length+' tagihan</span></div><div id="dueList"></div></section><section class="panel"><h3>Daftar Utang Supplier</h3><div id="apList"></div></section><section class="panel"><h3>Riwayat Faktur Pembelian</h3><div id="purchaseList"></div></section><section class="panel"><h3>Database Supplier</h3><div id="supplierList"></div></section>';
 const table=(rows,heads,fn)=>!rows.length?'<div class="empty">Belum ada data.</div>':'<div class="table-wrap"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(fn).join('')+'</tbody></table></div>';
 const dueRows=overdue.map(x=>'<tr><td>'+esc(x.supplierName)+'</td><td>'+esc(x.invoiceNo)+'</td><td>'+esc(x.dueDate)+'</td><td style="color:var(--bad);font-weight:700">'+rp(x.balance)+'</td><td><button class="secondary" data-pay="'+x.id+'">Bayar</button></td></tr>').join('');
 $('#dueList').innerHTML=table(overdue,['Supplier','Faktur','Jatuh Tempo','Sisa Utang','Aksi'],x=>'<tr><td>'+esc(x.supplierName)+'</td><td>'+esc(x.invoiceNo)+'</td><td>'+esc(x.dueDate)+'</td><td style="color:var(--bad);font-weight:700">'+rp(x.balance)+'</td><td><button class="secondary" data-pay="'+x.id+'">Bayar</button></td></tr>');
 $('#apList').innerHTML=table(payables.filter(x=>x.status!=='paid'),['Supplier','Faktur','Tanggal','Jatuh Tempo','Nilai Awal','Sisa','Status','Aksi'],x=>'<tr><td>'+esc(x.supplierName)+'</td><td>'+esc(x.invoiceNo)+'</td><td>'+esc(x.invoiceDate)+'</td><td>'+esc(x.dueDate||'-')+'</td><td>'+rp(x.amount)+'</td><td>'+rp(x.balance)+'</td><td><span class="pill">'+(x.dueDate<today()?'Terlambat':'Belum Lunas')+'</span></td><td><button class="secondary" data-pay="'+x.id+'">Catat Bayar</button></td></tr>');
 $('#purchaseList').innerHTML=table(purchases.slice().reverse(),['Tanggal','No. Faktur','Supplier','Item','Total','Pembayaran','Status','Aksi'],x=>'<tr><td>'+esc(x.date)+'</td><td>'+esc(x.invoiceNo)+'</td><td>'+esc(x.supplierName)+'</td><td>'+x.items.length+'</td><td>'+rp(x.total)+'</td><td>'+esc(x.paymentType)+'</td><td><span class="pill">'+(x.status==='cancelled'?'Dibatalkan':'Aktif')+'</span></td><td><button class="secondary" data-print-purchase="'+esc(x.id)+'">Cetak Struk</button> <button class="secondary" data-wa-purchase="'+esc(x.id)+'">Kirim WA</button> '+(x.status==='cancelled'?'':'<button class="danger" data-cancel-purchase="'+esc(x.id)+'">Batalkan</button>')+'</td></tr>');
 $('#supplierList').innerHTML=table(suppliers,['Supplier','Sales','WhatsApp','Alamat','Termin','Aksi'],x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.salesName||'-')+'</td><td>'+esc(x.phone||'-')+'</td><td>'+esc(x.address||'-')+'</td><td>'+esc(x.defaultTerm||'Tunai')+'</td><td><button class="secondary" data-edit-supplier="'+x.id+'">Edit</button> <button class="danger" data-del-supplier="'+x.id+'">Hapus</button></td></tr>');
 $('#newSupplier').onclick=()=>supplierForm();
 $('#newPurchase').onclick=()=>purchaseForm();
 root.onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.printPurchase){printPurchaseReceipt(b.dataset.printPurchase);return;}if(b.dataset.waPurchase){sendPurchaseReceiptWhatsApp(b.dataset.waPurchase);return;}if(b.dataset.cancelPurchase){cancelPurchase(b.dataset.cancelPurchase);return;}if(b.dataset.editSupplier)supplierForm(suppliers.find(x=>x.id===b.dataset.editSupplier));if(b.dataset.delSupplier){const id=b.dataset.delSupplier;if(purchases.some(x=>x.supplierId===id))return alert('Supplier sudah memiliki riwayat pembelian dan tidak dapat dihapus.');if(confirm('Hapus supplier ini?')){await remove('suppliers',id);mountPurchasing(root,user);}}if(b.dataset.pay)paymentForm(payables.find(x=>x.id===b.dataset.pay));};
 async function cancelPurchase(purchaseId){
  const purchase=purchases.find(x=>String(x.id)===String(purchaseId));
  if(!purchase)return alert('Faktur pembelian tidak ditemukan.');
  if(purchase.status==='cancelled')return alert('Faktur ini sudah dibatalkan.');
  const payable=payables.find(x=>String(x.purchaseId)===String(purchase.id));
  const paid=payments.filter(x=>payable&&String(x.payableId)===String(payable.id)).reduce((sum,x)=>sum+Number(x.amount||0),0);
  if(paid>0)return alert('Pembatalan ditolak. Faktur tempo ini sudah memiliki pembayaran supplier sebesar '+rp(paid)+'. Selesaikan penanganan pembayaran terlebih dahulu.');
  if(payable&&Number(payable.balance)!==Number(payable.amount))return alert('Pembatalan ditolak karena saldo utang faktur sudah berubah. Periksa riwayat pembayaran supplier.');
  const lines=(purchase.items||[]).map(x=>({name:x.name,qty:Number(x.baseQty??(Number(x.qty||0)*Number(x.factor||1))),productId:x.productId}));
  if(!lines.length||lines.some(x=>!x.productId||!(x.qty>0)))return alert('Rincian barang faktur tidak lengkap. Pembatalan otomatis dihentikan agar stok tidak salah.');
  const summary=lines.map(x=>x.name+' — '+x.qty).join('\n');
  if(!confirm('Batalkan faktur pembelian '+purchase.invoiceNo+'?\nSupplier: '+purchase.supplierName+'\n\nStok akan dikurangi kembali untuk barang berikut:\n'+summary+'\n\nRiwayat faktur tetap disimpan dengan status Dibatalkan.'))return;
  try{
   await atomic(['products','movements','purchases','payables'],st=>{
    let remaining=lines.length,failed=false;
    const apply=()=>{
     if(failed||remaining!==0)return;
     for(const line of lines){
      const req=st.products.get(line.productId);
      req.onsuccess=()=>{
       const product=req.result;
       if(!product||Number(product.stock||0)<line.qty){failed=true;try{req.transaction.abort()}catch{}return;}
       product.stock=Number(product.stock||0)-line.qty;
       product.updatedAt=stamp();
       st.products.put(dbSafe(product));
       st.movements.put(dbSafe({id:uid(),productId:product.id,productName:product.name,type:'pembatalan_pembelian',delta:-line.qty,note:'Pembatalan faktur '+purchase.invoiceNo+' · '+purchase.supplierName,time:stamp(),referenceId:purchase.id}));
      };
      req.onerror=()=>{failed=true;try{req.transaction.abort()}catch{}};
     }
     const current=st.purchases.get(purchase.id);
     current.onsuccess=()=>{
      const row=current.result;
      if(!row||row.status==='cancelled'){failed=true;try{current.transaction.abort()}catch{}return;}
      row.status='cancelled';row.cancelledAt=stamp();row.cancelledBy=String(user.name||user.id||'');row.cancellationNote='Stok dikembalikan dari faktur pembelian.';
      st.purchases.put(dbSafe(row));
     };
     if(payable){const ap=st.payables.get(payable.id);ap.onsuccess=()=>{const row=ap.result;if(!row||Number(row.balance)!==Number(row.amount)){failed=true;try{ap.transaction.abort()}catch{}return;}row.status='cancelled';row.balance=0;row.cancelledAt=stamp();st.payables.put(dbSafe(row));};}
    };
    // Validate all product stocks before applying any stock reversal.
    const checks=lines.map(line=>{const req=st.products.get(line.productId);req.onsuccess=()=>{if(!req.result||Number(req.result.stock||0)<line.qty){failed=true;try{req.transaction.abort()}catch{}return;}if(--remaining===0)apply();};req.onerror=()=>{failed=true;try{req.transaction.abort()}catch{}};});
   });
   alert('Faktur '+purchase.invoiceNo+' berhasil dibatalkan. Stok barang telah dikurangi kembali.');
   mountPurchasing(root,user);
  }catch(error){alert('Pembatalan tidak dilakukan. '+(error.message||'Periksa stok dan sinkronisasi, lalu coba lagi.'));}
 }
 function supplierForm(s){modal((s?'Edit':'Tambah')+' Supplier','<div class="form-grid">'+field('name','Nama Perusahaan / Supplier',s?.name||'')+field('sales','Nama Sales',s?.salesName||'')+field('phone','Nomor WhatsApp',s?.phone||'','tel')+field('address','Alamat',s?.address||'')+'<div class="field"><label>Termin Pembayaran Default</label><select id="term"><option '+(s?.defaultTerm!=='Tempo'?'selected':'')+'>Tunai</option><option '+(s?.defaultTerm==='Tempo'?'selected':'')+'>Tempo</option></select></div></div>',async()=>{const name=$('#name').value.trim();if(!name)throw Error('Nama supplier wajib diisi.');await put('suppliers',{...(s||{}),id:s?.id||uid(),name,salesName:$('#sales').value.trim(),phone:$('#phone').value.trim(),address:$('#address').value.trim(),defaultTerm:$('#term').value});mountPurchasing(root,user);});}
 function purchaseForm(){
 let lines=[];
 const body='<div class="form-grid">'+
 '<div class="field"><label>Supplier</label><select id="supplier"><option value="">Pilih supplier</option>'+suppliers.map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join('')+'</select></div>'+
 field('invoice','Nomor Faktur')+field('date','Tanggal Faktur',today(),'date')+
 '<div class="field"><label>Pembayaran</label><select id="ptype"><option>Tunai</option><option>Tempo</option></select></div>'+
 field('due','Tanggal Jatuh Tempo','','date')+
 '<div class="field"><label>Metode HPP</label><select id="costMode"><option value="wac">Rata-rata tertimbang</option><option value="last">Timpa dengan HPP terakhir</option></select></div></div>'+
 '<hr><div class="form-grid"><div class="field wide"><label>Cari Nama Produk</label><input id="productSearch" type="search" placeholder="Ketik nama atau SKU produk…" autocomplete="off"></div><div class="field"><label>Produk</label><select id="product"><option value="">Pilih produk</option>'+products.map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ('+esc(p.sku)+')</option>').join('')+'</select></div>'+field('qty','Jumlah Beli','1','number')+
 '<div class="field"><label>Satuan Beli</label><select id="unit"></select></div>'+field('price','Harga Beli per Satuan','0','number')+
 '<div class="field wide"><label>Harga Beli Sebelumnya</label><div id="previousPurchasePrice" class="muted" style="padding:10px 12px;background:var(--surface-2, #f3f4f6);border-radius:8px">Pilih produk untuk melihat harga sebelumnya.</div><small id="purchasePriceCompare" class="muted"></small></div>'+
 '</div><button type="button" class="secondary" id="addLine">Tambah ke daftar</button><div id="lines" class="table-wrap" style="margin-top:12px"></div><div class="grand-total" id="purchaseTotal">Rp 0</div>';
 modal('Faktur Penerimaan Barang',body,async()=>{
 const supplier=suppliers.find(x=>x.id===$('#supplier').value),invoiceNo=$('#invoice').value.trim(),date=$('#date').value,ptype=$('#ptype').value,dueDate=$('#due').value,mode=$('#costMode').value;
 if(!supplier||!invoiceNo||!date||!lines.length)throw Error('Supplier, nomor faktur, tanggal, dan minimal satu barang wajib diisi.');
 if(purchases.some(x=>x.supplierId===supplier.id&&x.invoiceNo.toLowerCase()===invoiceNo.toLowerCase()))throw Error('Nomor faktur ini sudah pernah dicatat untuk supplier tersebut.');
 if(ptype==='Tempo'&&(!dueDate||dueDate<date))throw Error('Tanggal jatuh tempo wajib diisi dan tidak boleh sebelum tanggal faktur.');
 const total=lines.reduce((a,x)=>a+x.qty*x.unitPrice,0),id=uid(),items=lines.map(x=>({...x}));
 if(user?.role==='cashier'&&!await devicePurchaseAccess())throw Error('Izin Pembelian & Utang sudah dicabut oleh Owner. Faktur tidak disimpan.');
 await atomic(['products','movements','purchases','payables'],st=>{
   items.forEach(line=>{const req=st.products.get(line.productId);req.onsuccess=()=>{const p=req.result;if(!p)throw new Error('Produk tidak ditemukan.');const oldQty=Number(p.stock||0),oldCost=Number(p.cost||0),newQty=oldQty+line.baseQty;p.stock=newQty;p.cost=mode==='last'?line.baseCost:((oldQty*oldCost)+(line.baseQty*line.baseCost))/Math.max(1,newQty);p.lastPurchaseCost=line.baseCost;p.updatedAt=stamp();st.products.put(dbSafe(p));st.movements.put(dbSafe({id:uid(),productId:p.id,productName:p.name,type:'pembelian',delta:line.baseQty,note:'Faktur '+invoiceNo+' · '+supplier.name,time:stamp(),referenceId:id}));};});
   st.purchases.put(dbSafe({id,supplierId:String(supplier.id),supplierName:String(supplier.name),invoiceNo,date,paymentType:ptype,dueDate:ptype==='Tempo'?dueDate:null,costMode,total,items,userId:String(user.id??''),userName:String(user.name??''),createdAt:stamp()}));
   if(ptype==='Tempo')st.payables.put(dbSafe({id:uid(),purchaseId:id,supplierId:String(supplier.id),supplierName:String(supplier.name),invoiceNo,invoiceDate:date,dueDate,amount:total,balance:total,status:'open',createdAt:stamp()}));
 });
 mountPurchasing(root,user);
 });
 const update=()=>{$('#lines').innerHTML=table(lines,['Produk','Qty','Satuan','Konversi','Harga/Satuan','Jumlah',''],x=>'<tr><td>'+esc(x.name)+'</td><td>'+x.qty+'</td><td>'+esc(x.unitName)+'</td><td>'+x.factor+'</td><td>'+rp(x.unitPrice)+'</td><td>'+rp(x.qty*x.unitPrice)+'</td><td><button class="danger" data-remove-line="'+x.productId+'">×</button></td></tr>');$('#purchaseTotal').textContent=rp(lines.reduce((a,x)=>a+x.qty*x.unitPrice,0));};
 const previousBaseCost=p=>{
  const hpp=Number(p?.cost);
  return Number.isFinite(hpp)&&hpp>0?hpp:null;
 };
 const refreshPreviousPrice=()=>{
  const p=products.find(x=>x.id===$('#product').value),factor=Number($('#unit').value)||1,base=previousBaseCost(p),box=$('#previousPurchasePrice'),compare=$('#purchasePriceCompare');
  if(!p){box.textContent='Pilih produk untuk melihat harga sebelumnya.';compare.textContent='';return;}
  if(base===null){box.textContent='HPP produk belum tersedia. Periksa data HPP pada produk.';compare.textContent='';return;}
  const prior=base*factor,unitName=$('#unit').selectedOptions[0]?.text.split(' × ')[0]||p.baseUnit||'satuan';
  box.textContent=rp(prior)+' per '+unitName+' (harga terakhir tercatat)';
  const entered=Number($('#price').value);
  if($('#price').value===''||!Number.isFinite(entered)||entered<=0){compare.textContent='Masukkan harga beli baru untuk membandingkan.';return;}
  const diff=entered-prior,pct=prior?Math.abs(diff)/prior*100:0;
  compare.textContent=diff===0?'Harga sama dengan pembelian sebelumnya.':(diff>0?'Lebih mahal ':'Lebih murah ')+rp(Math.abs(diff))+' ('+pct.toFixed(1)+'%) dibanding harga sebelumnya.';
 };
 const refreshUnits=()=>{const p=products.find(x=>x.id===$('#product').value),units=p?.units?.length?p.units:[{name:p?.baseUnit||'Pcs',factor:1}];$('#unit').innerHTML=units.map(u=>'<option value="'+u.factor+'">'+esc(u.name)+' × '+u.factor+'</option>').join('');refreshPreviousPrice();};
 $('#productSearch').oninput=()=>{const q=$('#productSearch').value.trim().toLocaleLowerCase('id-ID'),selected=$('#product').value,filtered=products.filter(p=>(p.name||'').toLocaleLowerCase('id-ID').includes(q)||(p.sku||'').toLocaleLowerCase('id-ID').includes(q));$('#product').innerHTML='<option value="">'+(filtered.length?'Pilih produk ('+filtered.length+')':'Produk tidak ditemukan')+'</option>'+filtered.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' ('+esc(p.sku)+')</option>').join('');if(filtered.some(p=>String(p.id)===selected))$('#product').value=selected;else refreshUnits();};$('#product').onchange=refreshUnits;$('#unit').onchange=refreshPreviousPrice;$('#price').oninput=refreshPreviousPrice;$('#ptype').onchange=()=>{$('#due').disabled=$('#ptype').value!=='Tempo';};$('#due').disabled=true;
 $('#addLine').onclick=()=>{const p=products.find(x=>x.id===$('#product').value),qty=Number($('#qty').value),factor=Number($('#unit').value),unitPrice=Number($('#price').value);if(!p||!(qty>0)||!(factor>0)||!(unitPrice>=0))return alert('Pilih produk dan isi jumlah serta harga yang valid.');if(lines.some(x=>x.productId===p.id))return alert('Produk sudah ada dalam daftar; hapus baris lama bila ingin mengganti.');lines.push({productId:p.id,sku:p.sku,name:p.name,qty,factor,unitName:$('#unit').selectedOptions[0].text.split(' × ')[0],baseQty:qty*factor,unitPrice,baseCost:unitPrice/factor});update();};
 $('#lines').onclick=e=>{const b=e.target.closest('[data-remove-line]');if(b){lines=lines.filter(x=>x.productId!==b.dataset.removeLine);update();}};
 }
 async function sendPurchaseReceiptWhatsApp(purchaseId){
  const p=purchases.find(x=>String(x.id)===String(purchaseId));
  if(!p)return alert('Data faktur tidak ditemukan.');
  const supplier=suppliers.find(x=>String(x.id)===String(p.supplierId));
  let phone=String(supplier?.phone||'').replace(/[^0-9]/g,'');
  if(phone.startsWith('0'))phone='62'+phone.slice(1);else if(phone.startsWith('8'))phone='62'+phone;
  if(!phone)return alert('Nomor WhatsApp supplier belum diisi. Lengkapi nomor di Database Supplier.');
  const items=p.items||[],width=900,pad=54,lineH=42,headerH=330,itemH=92,footerH=250,height=headerH+items.length*itemH+footerH;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);
  const text=(value,x,y,size=26,weight='400',color='#172033',align='left')=>{ctx.font=weight+' '+size+'px Arial, sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(String(value??''),x,y);};
  const rule=y=>{ctx.strokeStyle='#d9deea';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(width-pad,y);ctx.stroke();};
  let y=pad+12;
  ctx.fillStyle='#5548e8';ctx.fillRect(pad,y,width-pad*2,10);y+=18;
  const logo=new Image();logo.src='https://abazahra.github.io/Mamabo-Kasir/assets/mambo-app-icon.svg';
  await new Promise((resolve,reject)=>{logo.onload=resolve;logo.onerror=()=>reject(new Error('Logo MAMBO KASIR gagal dimuat.'));});
  ctx.drawImage(logo,pad,y,82,82);
  text('MAMBO',pad+102,y+42,38,'700','#5548e8');text('KASIR',pad+104,y+70,18,'700','#64748b');
  text('STRUK PEMBELIAN BARANG',width-pad,y+50,24,'700','#172033','right');y+=104;
  text('No. Faktur: '+p.invoiceNo,pad,y,24,'700');text('Tanggal: '+p.date,width-pad,y,24,'400','#172033','right');y+=42;
  text('Supplier: '+p.supplierName,pad,y,24);y+=42;
  text('Pembayaran: '+p.paymentType+(p.dueDate?'  |  Jatuh tempo: '+p.dueDate:''),pad,y,22,'400','#475569');y+=34;rule(y);y+=42;
  text('RINCIAN BARANG',pad,y,22,'700','#64748b');y+=48;
  text('PRODUK',pad,y,18,'700','#64748b');text('QTY',width-340,y,18,'700','#64748b','right');text('HARGA',width-210,y,18,'700','#64748b','right');text('JUMLAH',width-pad,y,18,'700','#64748b','right');y+=18;rule(y);
  for(const it of items){
   y+=48;
   const name=String(it.name||'Produk');text(name.slice(0,38),pad,y,22,'600');
   text(Number(it.qty||0)+' '+(it.unitName||''),width-340,y,20,'400','#172033','right');
   text(rp(it.unitPrice),width-210,y,20,'400','#172033','right');
   text(rp(Number(it.qty||0)*Number(it.unitPrice||0)),width-pad,y,20,'600','#172033','right');
   y+=26;rule(y);
  }
  y+=58;text('TOTAL PEMBELIAN',pad,y,26,'700');text(rp(p.total),width-pad,y,34,'700','#5548e8','right');y+=54;
  text('Status: '+(p.status==='cancelled'?'DIBATALKAN':'AKTIF'),pad,y,22,'700',p.status==='cancelled'?'#dc2626':'#16803d');y+=42;
  text('Dicatat oleh: '+(p.userName||'-'),pad,y,20,'400','#475569');y+=60;rule(y);
  text('Dokumen pembelian MAMBO KASIR',width/2,y+42,20,'400','#64748b','center');
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Gagal membuat gambar struk.')),'image/png'));
  const file=new File([blob],'Struk-Pembelian-'+String(p.invoiceNo||'MAMBO').replace(/[^a-z0-9_-]/gi,'_')+'.png',{type:'image/png'});
  const message='Struk pembelian MAMBO KASIR · Faktur '+p.invoiceNo+' · '+p.supplierName+' · Total '+rp(p.total);
  if(navigator.canShare&&navigator.canShare({files:[file]})&&navigator.share){
   try{await navigator.share({files:[file],title:'Struk Pembelian '+p.invoiceNo,text:message});return;}
   catch(error){if(error?.name==='AbortError')return;}
  }
  const objectUrl=URL.createObjectURL(blob),a=document.createElement('a');a.href=objectUrl;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
  const waUrl='https://wa.me/'+phone+'?text='+encodeURIComponent(message);
  window.open(waUrl,'_blank');
  alert('Gambar struk PNG sudah diunduh. Di WhatsApp, lampirkan gambar '+file.name+' dari folder Download sebelum menekan Kirim.');
 }

 function printPurchaseReceipt(purchaseId){const p=purchases.find(x=>String(x.id)===String(purchaseId));if(!p)return alert('Data faktur tidak ditemukan.');const win=window.open('','_blank','width=420,height=720');if(!win)return alert('Jendela cetak diblokir browser. Izinkan pop-up untuk situs MAMBO KASIR lalu coba lagi.');const rows=(p.items||[]).map((it,i)=>'<tr><td colspan="3" style="padding-top:8px">'+(i+1)+'. '+esc(it.name)+'</td></tr><tr><td>'+Number(it.qty||0)+' '+esc(it.unitName||'')+'</td><td style="text-align:right">'+rp(it.unitPrice)+'</td><td style="text-align:right">'+rp(Number(it.qty||0)*Number(it.unitPrice||0))+'</td></tr>').join('');win.document.open();win.document.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Struk Pembelian '+esc(p.invoiceNo)+'</title><style>*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#111;width:72mm;margin:0 auto;padding:5mm}h2,p{margin:0 0 6px}h2{text-align:center;font-size:16px}.brand-logo{display:block;width:22mm;height:22mm;object-fit:contain;margin:0 auto 3mm}.center{text-align:center}.line{border-top:1px dashed #333;margin:9px 0}table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.total{font-weight:bold;font-size:14px}.foot{text-align:center;margin-top:14px;font-size:10px}@page{size:80mm auto;margin:3mm}@media print{body{width:auto;padding:0}}</style></head><body><img class="brand-logo" src="https://abazahra.github.io/Mamabo-Kasir/assets/mambo-app-icon.svg" alt="Logo MAMBO KASIR"><h2>MAMBO KASIR</h2><p class="center">STRUK PEMBELIAN BARANG</p><div class="line"></div><p>No. Faktur: '+esc(p.invoiceNo)+'</p><p>Tanggal: '+esc(p.date)+'</p><p>Supplier: '+esc(p.supplierName)+'</p><p>Pembayaran: '+esc(p.paymentType)+'</p>'+(p.dueDate?'<p>Jatuh tempo: '+esc(p.dueDate)+'</p>':'')+'<div class="line"></div><table>'+rows+'</table><div class="line"></div><table><tr class="total"><td>TOTAL</td><td colspan="2" style="text-align:right">'+rp(p.total)+'</td></tr></table><div class="line"></div><p>Dicatat oleh: '+esc(p.userName||'-')+'</p><p class="foot">Dokumen pembelian MAMBO KASIR</p></body></html>');win.document.close();win.focus();win.print();}
 function paymentForm(ap){if(!ap)return;modal('Pembayaran Utang · '+ap.invoiceNo,'<p><b>'+esc(ap.supplierName)+'</b><br>Sisa tagihan: <b>'+rp(ap.balance)+'</b></p>'+field('amount','Nominal pembayaran','0','number')+field('date','Tanggal pembayaran',today(),'date')+field('method','Metode / Referensi','Tunai'),async()=>{const amount=Number($('#amount').value),date=$('#date').value;if(!(amount>0)||amount>ap.balance)throw Error('Nominal harus lebih dari nol dan tidak melebihi sisa utang.');if(!date)throw Error('Tanggal pembayaran wajib diisi.');const payment={id:uid(),payableId:ap.id,supplierId:ap.supplierId,supplierName:ap.supplierName,amount,date,method:$('#method').value,createdAt:stamp(),userId:user.id};await atomic(['payables','supplierPayments'],st=>{const r=st.payables.get(ap.id);r.onsuccess=()=>{const v=r.result;if(!v||v.balance<amount)throw new Error('Sisa utang berubah. Muat ulang dan coba lagi.');v.balance-=amount;v.status=v.balance===0?'paid':'open';v.paidAt=v.status==='paid'?stamp():null;st.payables.put(v);};st.supplierPayments.put(payment);});mountPurchasing(root,user);});}
}
