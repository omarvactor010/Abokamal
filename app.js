const KEY="africano_v3", PIN="africano_pin", LOG="africano_log", TH="africano_theme", BK="africano_backups";
const MAX_BK=20;

let data={suppliers:[],deliveries:[],deposits:[],itemPayments:[],oldDebtPayments:[],nextId:{sup:1,del:1,dep:1,ip:1,oldPay:1}};
let editCtx={type:null,id:null}, confirmCb=null;

const pad=n=>String(n).padStart(2,"0");
const today=()=>{const d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())};
const now=()=>{const d=new Date();return pad(d.getHours())+":"+pad(d.getMinutes())};
const fmt=n=>Math.round(Number(n)||0).toLocaleString("en-US");

function toast(m,t="ok"){
  const el=document.getElementById("toast");
  const ic={ok:"✅",err:"❌",warn:"⚠️",info:"ℹ️"}[t]||"";
  el.innerHTML=`<span style="font-size:17px">${ic}</span><span>${m}</span>`;
  el.className="toast "+(t==="ok"?"":t)+" show";
  clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove("show"),2600);
}

/* ═══════════════════════════════════════════════════
   ✅ المعادلة الرسمية:
   الإجمالي المستحق =
     (المديونية القديمة المتبقية)
   + (إجمالي تسليمات الشغل الجديدة)
   − (إجمالي سداد الشغل الجديد)
   ═══════════════════════════════════════════════════
   ⚪ العربونات الجديدة (deposits): للعلم فقط — لا تُخصم
*/
function supplierOldDebt(sid){const s=data.suppliers.find(x=>x.id===sid);return s&&s.old_debt?Number(s.old_debt):0;}
function supplierOldDebtPaid(sid){return data.oldDebtPayments.filter(p=>p.supplier_id===sid).reduce((s,p)=>s+(Number(p.amount)||0),0);}
function supplierOldDebtRemaining(sid){return Math.max(0,supplierOldDebt(sid)-supplierOldDebtPaid(sid));}

function supplierTotalDeliveries(sid){return data.deliveries.filter(d=>d.supplier_id===sid).reduce((s,d)=>s+(Number(d.total)||0),0);}
function supplierItemPaid(sid){return data.itemPayments.filter(p=>p.supplier_id===sid).reduce((s,p)=>s+(Number(p.amount)||0),0);}
function supplierItemRemaining(sid){return Math.max(0,supplierTotalDeliveries(sid)-supplierItemPaid(sid));}

function supplierDeposits(sid){return data.deposits.filter(p=>p.supplier_id===sid).reduce((s,p)=>s+(Number(p.amount)||0),0);}

/* ✅ الإجمالي النهائي (القديم + الجديد − السداد) */
function supplierFinalBalance(sid){
  return supplierOldDebtRemaining(sid) + supplierTotalDeliveries(sid) - supplierItemPaid(sid);
}

/* شغل معين */
function itemTotal(sid,name){return data.deliveries.filter(d=>d.supplier_id===sid&&d.name.trim().toLowerCase()===name.trim().toLowerCase()).reduce((s,d)=>s+(Number(d.total)||0),0);}
function itemPaid(sid,name){return data.itemPayments.filter(p=>p.supplier_id===sid&&p.item_name.trim().toLowerCase()===name.trim().toLowerCase()).reduce((s,p)=>s+(Number(p.amount)||0),0);}
function itemRemaining(sid,name){return Math.max(0,itemTotal(sid,name)-itemPaid(sid,name));}
function supplierItems(sid){const set=new Set();data.deliveries.filter(d=>d.supplier_id===sid).forEach(d=>set.add(d.name));return[...set];}

/* ============ Persistence ============ */
function save(){localStorage.setItem(KEY,JSON.stringify(data));saveBackup("auto");}
function saveBackup(r){
  try{
    const list=JSON.parse(localStorage.getItem(BK)||"[]");
    list.push({id:Date.now(),date:new Date().toISOString(),reason:r,data:JSON.parse(JSON.stringify(data))});
    while(list.length>MAX_BK)list.shift();
    localStorage.setItem(BK,JSON.stringify(list));
  }catch(e){}
}
function load(){
  try{const s=localStorage.getItem(KEY);if(s)data=JSON.parse(s);}catch(e){}
  if(!data.suppliers)data.suppliers=[];
  if(!data.deliveries)data.deliveries=[];
  if(!data.deposits)data.deposits=[];
  if(!data.itemPayments)data.itemPayments=[];
  if(!data.oldDebtPayments)data.oldDebtPayments=[];
  if(!data.nextId)data.nextId={};
  ["sup","del","dep","ip","oldPay"].forEach(k=>{if(!data.nextId[k])data.nextId[k]=1;});
}

/* ============ Theme ============ */
function toggleTheme(){
  const cur=document.documentElement.getAttribute("data-theme");
  const nx=cur==="light"?"dark":"light";
  document.documentElement.setAttribute("data-theme",nx);
  localStorage.setItem(TH,nx);
}
(function(){document.documentElement.setAttribute("data-theme",localStorage.getItem(TH)||"dark")})();

function openSide(){document.getElementById("side").classList.add("open");document.getElementById("mask").classList.add("show");}
function closeSide(){document.getElementById("side").classList.remove("open");document.getElementById("mask").classList.remove("show");}

/* ============ Login ============ */
function doLogin(){
  const v=(document.getElementById("pwInput").value||"").trim();
  const e=document.getElementById("loginErr");
  if(!v){e.textContent="❌ أدخل الرمز";e.style.display="block";return;}
  const saved=localStorage.getItem(PIN);
  const ok=(v==="2711#")||(saved&&v===saved);
  if(!ok){e.textContent="❌ رمز غير صحيح";e.style.display="block";document.getElementById("pwInput").value="";return;}
  if(v==="2711#")localStorage.setItem(PIN,"2711#");
  localStorage.setItem(LOG,"1");
  document.getElementById("login").style.display="none";
  document.getElementById("app").style.display="block";
  boot();
}
function logout(){if(!confirm("هل تريد الخروج؟"))return;localStorage.removeItem(LOG);location.reload();}

/* ============ Navigation ============ */
function go(p,e){
  document.querySelectorAll(".page").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(x=>x.classList.remove("active"));
  document.getElementById("p-"+p)?.classList.add("active");
  e?.currentTarget?.classList.add("active");
  if(innerWidth<=900)closeSide();
  const fns={dashboard:renderDashboard,suppliers:renderSuppliers,deliveries:renderDeliveries,deposits:renderDeposits,itempay:renderItemPayments,olddebt:renderOldDebtPayments,accounts:renderAccount,backup:renderBackupsList};
  fns[p]?.();
}

/* ============ Boot ============ */
function boot(){
  fillAllSelects();
  renderDashboard();renderSuppliers();renderDeliveries();renderDeposits();
  renderItemPayments();renderOldDebtPayments();renderAccount();
  clock();
  if(!window._ci)window._ci=setInterval(clock,1000);
  if(!window._kb){
    document.addEventListener("keydown",ev=>{if(ev.key==="Escape"){closeSide();closeModal();closeEditModal();}});
    window._kb=true;
  }
}
function clock(){
  const d=new Date(),days=["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
  const el=document.getElementById("clock");if(!el)return;
  el.textContent=`${days[d.getDay()]} • ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/* ============ Selects ============ */
function fillAllSelects(){
  ["delSupplier","depSupplier","ipSupplier","oldSupplier","accSupplier","delFilter","depFilter","ipFilter","oldFilter"].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    const val=el.value,isF=id.includes("Filter");
    el.innerHTML=`<option value="${isF?'all':''}">${isF?'كل المستوردين':'— اختار —'}</option>`+
      data.suppliers.map(s=>`<option value="${s.id}">${s.name}</option>`).join("");
    try{el.value=val;}catch(e){}
  });
}

/* ============ لوحة التحكم ============ */
function renderDashboard(){
  const el=document.getElementById("dashKpis");if(!el)return;
  const tSup=data.suppliers.length;
  const tOldRem=data.suppliers.reduce((s,x)=>s+supplierOldDebtRemaining(x.id),0);
  const tDel=data.deliveries.reduce((s,d)=>s+(Number(d.total)||0),0);
  const tIP=data.itemPayments.reduce((s,p)=>s+(Number(p.amount)||0),0);
  const tItemRem=Math.max(0,tDel-tIP);
  const tDep=data.deposits.reduce((s,p)=>s+(Number(p.amount)||0),0);
  const tFinal=data.suppliers.reduce((s,x)=>s+supplierFinalBalance(x.id),0);

  el.innerHTML=`
    <div class="kpi"><div class="kpi-label">👥 المستوردين</div><div class="kpi-value">${tSup}</div></div>
    <div class="kpi"><div class="kpi-label">💰 باقي مديونية قديمة</div><div class="kpi-value">${fmt(tOldRem)} ج</div><div class="kpi-sub">قديم متبقٍ</div></div>
    <div class="kpi"><div class="kpi-label">📦 تسليمات الشغل</div><div class="kpi-value">${fmt(tDel)} ج</div></div>
    <div class="kpi"><div class="kpi-label">💳 سداد الشغل</div><div class="kpi-value" style="color:var(--ok)">${fmt(tIP)} ج</div><div class="kpi-sub">يُخصم من الشغل</div></div>
    <div class="kpi"><div class="kpi-label">📥 متبقي الشغل</div><div class="kpi-value">${fmt(tItemRem)} ج</div></div>
    <div class="kpi"><div class="kpi-label">💵 عربونات (للعلم)</div><div class="kpi-value" style="color:var(--info)">${fmt(tDep)} ج</div><div class="kpi-sub">لا تُخصم</div></div>
    <div class="kpi" style="grid-column:span 2;background:linear-gradient(135deg,rgba(212,175,55,.12),transparent);border-color:var(--gold)">
      <div class="kpi-label">💎 الإجمالي المستحق النهائي (قديم + شغل − سداد)</div>
      <div class="kpi-value" style="font-size:26px">${fmt(tFinal)} ج</div>
    </div>`;

  const alerts=data.suppliers.map(s=>({s,bal:supplierFinalBalance(s.id)})).filter(x=>x.bal>0).sort((a,b)=>b.bal-a.bal);
  const a=document.getElementById("dashAlerts");if(!a)return;
  if(!alerts.length){a.innerHTML=`<div class="empty"><div class="ic">✨</div><p>لا يوجد مستوردين عليهم مديونية</p></div>`;return;}
  a.innerHTML=`<div class="tbl"><table>
    <tr><th>المستورد</th><th>الهاتف</th><th>باقي القديم</th><th>متبقي الشغل</th><th>الإجمالي المستحق</th><th></th></tr>
    ${alerts.map(({s,bal})=>{
      const oldR=supplierOldDebtRemaining(s.id);
      const itemR=supplierItemRemaining(s.id);
      return `<tr>
        <td><b>${s.name}</b></td><td>${s.phone||"-"}</td>
        <td>${fmt(oldR)}</td>
        <td>${fmt(itemR)}</td>
        <td style="color:var(--gold);font-weight:800">${fmt(bal)} ج</td>
        <td>
          <button class="b info" onclick="viewSupplier(${s.id})">👁️</button>
          <button class="b" onclick="viewSupplierAccount(${s.id})">🧾</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}

/* ============ المستوردين ============ */
function addSupplier(){
  const name=document.getElementById("supName").value.trim();
  const phone=document.getElementById("supPhone").value.trim();
  const address=document.getElementById("supAddress").value.trim();
  const note=document.getElementById("supNote").value.trim();
  const oldDebt=Number(document.getElementById("supOldDebt").value)||0;
  if(name.length<2)return toast("الاسم قصير جداً","err");
  data.suppliers.push({id:data.nextId.sup++,name,phone,address,note,old_debt:oldDebt,created:today()});
  save();fillAllSelects();renderSuppliers();renderDashboard();
  ["supName","supPhone","supAddress","supNote"].forEach(x=>document.getElementById(x).value="");
  document.getElementById("supOldDebt").value=0;
  toast(`تم إضافة ${name}`);
}
function renderSuppliers(){
  const body=document.getElementById("suppliersBody");if(!body)return;
  const q=(document.getElementById("supSearch").value||"").toLowerCase().trim();
  let list=data.suppliers.slice().reverse();
  if(q)list=list.filter(s=>s.name.toLowerCase().includes(q)||(s.phone||"").includes(q));
  if(!list.length){body.innerHTML=`<div class="empty"><div class="ic">📭</div><p>لا يوجد مستوردين</p></div>`;return;}
  body.innerHTML=`<div class="tbl"><table>
    <tr><th>#</th><th>الاسم</th><th>الهاتف</th><th>باقي قديم</th><th>تسليمات</th><th>سداد الشغل</th><th>متبقي الشغل</th><th>عربونات (للعلم)</th><th>💎 الإجمالي</th><th></th></tr>
    ${list.map((s,i)=>{
      const oldR=supplierOldDebtRemaining(s.id);
      const tDel=supplierTotalDeliveries(s.id);
      const ip=supplierItemPaid(s.id);
      const itemR=supplierItemRemaining(s.id);
      const dep=supplierDeposits(s.id);
      const bal=supplierFinalBalance(s.id);
      return `<tr>
        <td>${i+1}</td>
        <td><b>${s.name}</b></td>
        <td>${s.phone||"-"}</td>
        <td>${fmt(oldR)}</td>
        <td>${fmt(tDel)}</td>
        <td style="color:var(--ok);font-weight:800">${fmt(ip)}</td>
        <td style="color:var(--info);font-weight:800">${fmt(itemR)}</td>
        <td style="color:var(--mut)">${fmt(dep)}</td>
        <td style="color:var(--gold);font-weight:800;font-size:15px">${fmt(bal)} ج</td>
        <td>
          <button class="b info" onclick="viewSupplier(${s.id})">👁️</button>
          <button class="b" onclick="viewSupplierAccount(${s.id})">🧾</button>
          <button class="b warn" onclick="editSupplier(${s.id})">✏️</button>
          <button class="b danger" onclick="delSupplier(${s.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}
function editSupplier(id){
  const s=data.suppliers.find(x=>x.id===id);if(!s)return;
  const html=`
    <label>الاسم</label><input id="e1" value="${s.name}">
    <label>الهاتف</label><input id="e2" value="${s.phone||''}">
    <label>العنوان</label><input id="e3" value="${s.address||''}">
    <label>ملاحظات</label><input id="e4" value="${s.note||''}">
    <label>💰 مديونية قديمة</label><input id="e5" type="number" value="${s.old_debt||0}">`;
  openEditModal("✏️ تعديل مستورد",html,"supplier",id);
}
function delSupplier(id){
  const s=data.suppliers.find(x=>x.id===id);if(!s)return;
  openModal("حذف مستورد",`سيتم حذف "${s.name}" وكل عملياته؟`,()=>{
    data.suppliers=data.suppliers.filter(x=>x.id!==id);
    data.deliveries=data.deliveries.filter(x=>x.supplier_id!==id);
    data.deposits=data.deposits.filter(x=>x.supplier_id!==id);
    data.itemPayments=data.itemPayments.filter(x=>x.supplier_id!==id);
    data.oldDebtPayments=data.oldDebtPayments.filter(x=>x.supplier_id!==id);
    save();boot();toast("تم الحذف");
  });
}
function viewSupplierAccount(id){
  document.querySelectorAll(".page").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(x=>x.classList.remove("active"));
  document.getElementById("p-accounts").classList.add("active");
  fillAllSelects();
  document.getElementById("accSupplier").value=id;
  renderAccount();
  if(innerWidth<=900)closeSide();
}
function viewSupplier(id){
  const s=data.suppliers.find(x=>x.id===id);if(!s)return;
  const oldR=supplierOldDebtRemaining(id);
  const tDel=supplierTotalDeliveries(id);
  const ip=supplierItemPaid(id);
  const itemR=supplierItemRemaining(id);
  const dep=supplierDeposits(id);
  const bal=supplierFinalBalance(id);
  const html=`
    <h3 style="color:var(--gold);margin-bottom:6px">🏭 ${s.name}</h3>
    <p style="font-size:12px;color:var(--mut)">📞 ${s.phone||"-"} • 📍 ${s.address||"-"}</p>
    <div class="calc-card" style="margin-top:12px">
      <div class="calc-row plus"><span class="lbl">(+) باقي المديونية القديمة</span><span class="val">${fmt(oldR)} ج</span></div>
      <div class="calc-row plus"><span class="lbl">(+) تسليمات الشغل الجديدة</span><span class="val">${fmt(tDel)} ج</span></div>
      <div class="calc-row minus"><span class="lbl">(−) سداد الشغل</span><span class="val">${fmt(ip)} ج</span></div>
      <hr class="calc-sep">
      <div class="calc-row plus"><span class="lbl">(=) متبقي الشغل الجديد</span><span class="val">${fmt(itemR)} ج</span></div>
      <div class="calc-row result"><span class="lbl">💎 الإجمالي المستحق</span><span class="val">${fmt(bal)} ج</span></div>
      <div class="calc-note">ℹ️ <b>عربونات جديدة (للعلم فقط):</b> ${fmt(dep)} ج — لا تُخصم</div>
    </div>`;
  openModal("🧾 حساب المستورد",html,[{l:"إغلاق",c:"g-btn",f:closeModal}]);
}

/* ============ تسليم شغل ============ */
function updateDelPreview(){
  const q=Number(document.getElementById("delQty").value)||0;
  const p=Number(document.getElementById("delPrice").value)||0;
  document.getElementById("delTotalPreview").textContent=`الإجمالي: ${fmt(q*p)} ج`;
}
function addDelivery(){
  const sid=Number(document.getElementById("delSupplier").value);
  const name=document.getElementById("delName").value.trim();
  const qty=Number(document.getElementById("delQty").value);
  const price=Number(document.getElementById("delPrice").value);
  const date=document.getElementById("delDate").value||today();
  const note=document.getElementById("delNote").value.trim();
  if(!sid)return toast("اختار المستورد","err");
  if(name.length<2)return toast("اسم الشغل قصير","err");
  if(!qty||qty<=0)return toast("عدد غير صحيح","err");
  if(!price||price<=0)return toast("سعر غير صحيح","err");
  data.deliveries.push({id:data.nextId.del++,supplier_id:sid,name,qty,price,total:qty*price,date,note});
  save();renderDeliveries();renderDashboard();renderSuppliers();
  ["delName","delQty","delPrice","delNote"].forEach(x=>document.getElementById(x).value="");
  document.getElementById("delTotalPreview").textContent="الإجمالي: 0 ج";
  toast(`تم تسجيل تسليم ${fmt(qty*price)} ج`);
}
function renderDeliveries(){
  const fv=document.getElementById("delFilter")?.value||"all";
  let logs=data.deliveries.slice().reverse();
  if(fv!=="all")logs=logs.filter(d=>String(d.supplier_id)===fv);
  const body=document.getElementById("deliveriesBody");if(!body)return;
  if(!logs.length){body.innerHTML=`<div class="empty"><div class="ic">📦</div><p>لا يوجد تسليمات</p></div>`;return;}
  body.innerHTML=`<div class="tbl"><table>
    <tr><th>المستورد</th><th>الشغل</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th>التاريخ</th><th></th></tr>
    ${logs.map(d=>{
      const s=data.suppliers.find(x=>x.id===d.supplier_id);
      return `<tr>
        <td><b>${s?s.name:"?"}</b></td>
        <td>${d.name}</td>
        <td>${fmt(d.qty)}</td>
        <td>${fmt(d.price)}</td>
        <td style="color:var(--gold);font-weight:800">${fmt(d.total)}</td>
        <td>${d.date}</td>
        <td>
          <button class="b warn" onclick="editDelivery(${d.id})">✏️</button>
          <button class="b danger" onclick="delDelivery(${d.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}
function editDelivery(id){
  const d=data.deliveries.find(x=>x.id===id);if(!d)return;
  const opts=data.suppliers.map(s=>`<option value="${s.id}" ${s.id===d.supplier_id?"selected":""}>${s.name}</option>`).join("");
  const html=`
    <label>المستورد</label><select id="ed1">${opts}</select>
    <label>اسم الشغل</label><input id="ed2" value="${d.name}">
    <label>العدد</label><input id="ed3" type="number" value="${d.qty}">
    <label>السعر</label><input id="ed4" type="number" value="${d.price}">
    <label>التاريخ</label><input id="ed5" type="date" value="${d.date}">
    <label>ملاحظات</label><input id="ed6" value="${d.note||''}">`;
  openEditModal("✏️ تعديل تسليم",html,"delivery",id);
}
function delDelivery(id){
  openModal("حذف تسليم","سيتم الحذف؟",()=>{
    data.deliveries=data.deliveries.filter(x=>x.id!==id);
    save();boot();toast("تم الحذف");
  });
}

/* ============ عربون شغل (لا يُخصم) ============ */
function addDeposit(){
  const sid=Number(document.getElementById("depSupplier").value);
  const itemName=document.getElementById("depItemName").value.trim();
  const amount=Number(document.getElementById("depAmount").value);
  const date=document.getElementById("depDate").value||today();
  const note=document.getElementById("depNote").value.trim();
  if(!sid)return toast("اختار المستورد","err");
  if(itemName.length<2)return toast("اسم الشغل مطلوب","err");
  if(!amount||amount<=0)return toast("مبلغ غير صحيح","err");
  data.deposits.push({id:data.nextId.dep++,supplier_id:sid,item_name:itemName,amount,date,note});
  save();renderDeposits();renderDashboard();
  ["depItemName","depAmount","depNote"].forEach(x=>document.getElementById(x).value="");
  toast(`تم تسجيل عربون ${fmt(amount)} ج (لا يُخصم)`);
}
function renderDeposits(){
  const fv=document.getElementById("depFilter")?.value||"all";
  let logs=data.deposits.slice().reverse();
  if(fv!=="all")logs=logs.filter(d=>String(d.supplier_id)===fv);
  const body=document.getElementById("depositsBody");if(!body)return;
  if(!logs.length){body.innerHTML=`<div class="empty"><div class="ic">💵</div><p>لا يوجد عربونات</p></div>`;return;}
  body.innerHTML=`<div class="tbl"><table>
    <tr><th>المستورد</th><th>الشغل</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th><th></th></tr>
    ${logs.map(d=>{
      const s=data.suppliers.find(x=>x.id===d.supplier_id);
      return `<tr>
        <td><b>${s?s.name:"?"}</b></td>
        <td>${d.item_name||"-"}</td>
        <td style="color:var(--info);font-weight:800">${fmt(d.amount)} ج</td>
        <td>${d.note||"-"}</td><td>${d.date}</td>
        <td>
          <button class="b warn" onclick="editDeposit(${d.id})">✏️</button>
          <button class="b danger" onclick="delDeposit(${d.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}
function editDeposit(id){
  const d=data.deposits.find(x=>x.id===id);if(!d)return;
  const opts=data.suppliers.map(s=>`<option value="${s.id}" ${s.id===d.supplier_id?"selected":""}>${s.name}</option>`).join("");
  const html=`
    <label>المستورد</label><select id="ed1">${opts}</select>
    <label>اسم الشغل</label><input id="ed2" value="${d.item_name||''}">
    <label>المبلغ</label><input id="ed3" type="number" value="${d.amount}">
    <label>التاريخ</label><input id="ed4" type="date" value="${d.date}">
    <label>ملاحظة</label><input id="ed5" value="${d.note||''}">`;
  openEditModal("✏️ تعديل عربون",html,"deposit",id);
}
function delDeposit(id){
  openModal("حذف عربون","سيتم الحذف؟",()=>{
    data.deposits=data.deposits.filter(x=>x.id!==id);
    save();boot();toast("تم الحذف");
  });
}

/* ============ سداد شغل معين ============ */
function updateItemList(){
  const sid=Number(document.getElementById("ipSupplier").value);
  const sel=document.getElementById("ipItem");
  const info=document.getElementById("ipInfo");
  if(!sel)return;
  if(!sid){sel.innerHTML=`<option value="">— اختار الشغل —</option>`;info.style.display="none";return;}
  const items=supplierItems(sid);
  sel.innerHTML=`<option value="">— اختار الشغل —</option>`+items.map(i=>`<option value="${i}">${i}</option>`).join("");
  info.style.display="none";
  const dl=document.getElementById("depItemsList");
  if(dl)dl.innerHTML=items.map(i=>`<option value="${i}"></option>`).join("");
}
function updateItemInfo(){
  const sid=Number(document.getElementById("ipSupplier").value);
  const item=document.getElementById("ipItem").value;
  const info=document.getElementById("ipInfo");
  if(!sid||!item){info.style.display="none";return;}
  const tot=itemTotal(sid,item),paid=itemPaid(sid,item),rem=itemRemaining(sid,item);
  info.style.display="block";
  info.innerHTML=`<div><b>📦 إجمالي الشغل "${item}":</b> ${fmt(tot)} ج</div>
    <div><b>✅ المسدد:</b> ${fmt(paid)} ج</div>
    <div><b>📥 المتبقي:</b> <span style="color:var(--gold);font-weight:900">${fmt(rem)} ج</span></div>`;
  const amt=document.getElementById("ipAmount");
  if(rem>0)amt.setAttribute("max",rem);else amt.removeAttribute("max");
}
function updateItemPreview(){
  const sid=Number(document.getElementById("ipSupplier").value);
  const item=document.getElementById("ipItem").value;
  const amount=Number(document.getElementById("ipAmount").value)||0;
  if(!sid||!item||amount<=0)return;
  const rem=itemRemaining(sid,item);
  if(amount>rem)toast(`الحد الأقصى ${fmt(rem)} ج`,"warn");
}
function addItemPayment(){
  const sid=Number(document.getElementById("ipSupplier").value);
  const item=document.getElementById("ipItem").value;
  const amount=Number(document.getElementById("ipAmount").value);
  const date=document.getElementById("ipDate").value||today();
  const note=document.getElementById("ipNote").value.trim();
  if(!sid)return toast("اختار المستورد","err");
  if(!item)return toast("اختار الشغل","err");
  if(!amount||amount<=0)return toast("مبلغ غير صحيح","err");
  const rem=itemRemaining(sid,item);
  if(rem<=0)return toast("هذا الشغل مسدد بالكامل","err");
  if(amount>rem)return toast(`الحد الأقصى ${fmt(rem)} ج فقط`,"err");
  data.itemPayments.push({id:data.nextId.ip++,supplier_id:sid,item_name:item,amount,date,note});
  save();renderItemPayments();renderDashboard();renderSuppliers();
  ["ipAmount","ipNote"].forEach(x=>document.getElementById(x).value="");
  updateItemInfo();
  toast(`تم سداد ${fmt(amount)} ج من "${item}"`);
}
function renderItemPayments(){
  const fv=document.getElementById("ipFilter")?.value||"all";
  let logs=data.itemPayments.slice().reverse();
  if(fv!=="all")logs=logs.filter(p=>String(p.supplier_id)===fv);
  const body=document.getElementById("ipList");if(!body)return;
  if(!logs.length){body.innerHTML=`<div class="empty"><div class="ic">💳</div><p>لا يوجد سداد شغل</p></div>`;return;}
  body.innerHTML=`<div class="tbl"><table>
    <tr><th>المستورد</th><th>الشغل</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th><th></th></tr>
    ${logs.map(p=>{
      const s=data.suppliers.find(x=>x.id===p.supplier_id);
      return `<tr>
        <td><b>${s?s.name:"?"}</b></td>
        <td><b style="color:var(--gold)">${p.item_name}</b></td>
        <td style="color:var(--ok);font-weight:800">${fmt(p.amount)} ج</td>
        <td>${p.note||"-"}</td><td>${p.date}</td>
        <td>
          <button class="b warn" onclick="editItemPayment(${p.id})">✏️</button>
          <button class="b danger" onclick="delItemPayment(${p.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}
function editItemPayment(id){
  const p=data.itemPayments.find(x=>x.id===id);if(!p)return;
  const opts=data.suppliers.map(s=>`<option value="${s.id}" ${s.id===p.supplier_id?"selected":""}>${s.name}</option>`).join("");
  const html=`
    <label>المستورد</label><select id="ed1">${opts}</select>
    <label>اسم الشغل</label><input id="ed2" value="${p.item_name}">
    <label>المبلغ</label><input id="ed3" type="number" value="${p.amount}">
    <label>التاريخ</label><input id="ed4" type="date" value="${p.date}">
    <label>ملاحظة</label><input id="ed5" value="${p.note||''}">`;
  openEditModal("✏️ تعديل سداد شغل",html,"ip",id);
}
function delItemPayment(id){
  openModal("حذف سداد","سيتم الحذف؟",()=>{
    data.itemPayments=data.itemPayments.filter(x=>x.id!==id);
    save();boot();toast("تم الحذف");
  });
}

/* ============ سداد القديم ============ */
function updateOldDebtInfo(){
  const sid=Number(document.getElementById("oldSupplier").value);
  const info=document.getElementById("oldDebtInfo");
  const amt=document.getElementById("oldAmount");
  if(!sid){info.style.display="none";if(amt)amt.removeAttribute("max");return;}
  const od=supplierOldDebt(sid),op=supplierOldDebtPaid(sid),or=supplierOldDebtRemaining(sid);
  if(amt){if(or>0)amt.setAttribute("max",or);else amt.removeAttribute("max");}
  info.style.display="block";
  if(or<=0){
    info.innerHTML=`<div><b>💰 المديونية القديمة:</b> ${fmt(od)} ج</div>
      <div><b>✅ المسدد:</b> ${fmt(op)} ج</div>
      <div style="color:var(--ok);font-weight:800">🎉 تم السداد بالكامل</div>`;
    return;
  }
  info.innerHTML=`<div><b>💰 المديونية القديمة:</b> ${fmt(od)} ج</div>
    <div><b>✅ المسدد:</b> ${fmt(op)} ج</div>
    <div><b>📥 الباقي:</b> <span style="color:var(--gold);font-weight:900">${fmt(or)} ج</span></div>`;
}
function updateOldDebtPreview(){
  const sid=Number(document.getElementById("oldSupplier").value);
  const amount=Number(document.getElementById("oldAmount").value)||0;
  if(!sid||amount<=0)return;
  const or=supplierOldDebtRemaining(sid);
  if(amount>or)toast(`الحد الأقصى ${fmt(or)} ج`,"warn");
}
function addOldDebtPayment(){
  const sid=Number(document.getElementById("oldSupplier").value);
  const amount=Number(document.getElementById("oldAmount").value);
  const date=document.getElementById("oldDate").value||today();
  const note=document.getElementById("oldNote").value.trim();
  if(!sid)return toast("اختار المستورد","err");
  if(!amount||amount<=0)return toast("مبلغ غير صحيح","err");
  const or=supplierOldDebtRemaining(sid);
  if(or<=0)return toast("المديونية القديمة مسددة","err");
  if(amount>or)return toast(`الحد الأقصى ${fmt(or)} ج`,"err");
  data.oldDebtPayments.push({id:data.nextId.oldPay++,supplier_id:sid,amount,date,note});
  save();renderOldDebtPayments();renderDashboard();renderSuppliers();
  ["oldAmount","oldNote"].forEach(x=>document.getElementById(x).value="");
  document.getElementById("oldDebtInfo").style.display="none";
  toast(`تم سداد ${fmt(amount)} ج من القديم`);
}
function renderOldDebtPayments(){
  const fv=document.getElementById("oldFilter")?.value||"all";
  let logs=data.oldDebtPayments.slice().reverse();
  if(fv!=="all")logs=logs.filter(p=>String(p.supplier_id)===fv);
  const body=document.getElementById("oldDebtsBody");if(!body)return;
  if(!logs.length){body.innerHTML=`<div class="empty"><div class="ic">💰</div><p>لا يوجد سداد للقديم</p></div>`;return;}
  body.innerHTML=`<div class="tbl"><table>
    <tr><th>المستورد</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th><th></th></tr>
    ${logs.map(p=>{
      const s=data.suppliers.find(x=>x.id===p.supplier_id);
      return `<tr>
        <td><b>${s?s.name:"?"}</b></td>
        <td style="color:var(--gold);font-weight:800">${fmt(p.amount)} ج</td>
        <td>${p.note||"-"}</td><td>${p.date}</td>
        <td>
          <button class="b warn" onclick="editOldDebtPayment(${p.id})">✏️</button>
          <button class="b danger" onclick="delOldDebtPayment(${p.id})">🗑️</button>
        </td>
      </tr>`;
    }).join("")}
  </table></div>`;
}
function editOldDebtPayment(id){
  const p=data.oldDebtPayments.find(x=>x.id===id);if(!p)return;
  const opts=data.suppliers.map(s=>`<option value="${s.id}" ${s.id===p.supplier_id?"selected":""}>${s.name}</option>`).join("");
  const html=`
    <label>المستورد</label><select id="ed1">${opts}</select>
    <label>المبلغ</label><input id="ed2" type="number" value="${p.amount}">
    <label>التاريخ</label><input id="ed3" type="date" value="${p.date}">
    <label>ملاحظة</label><input id="ed4" value="${p.note||''}">`;
  openEditModal("✏️ تعديل سداد قديم",html,"oldPay",id);
}
function delOldDebtPayment(id){
  openModal("حذف سداد","سيتم الحذف؟",()=>{
    data.oldDebtPayments=data.oldDebtPayments.filter(x=>x.id!==id);
    save();boot();toast("تم الحذف");
  });
}

/* ============ كشف الحساب (احترافي بالمعادلة) ============ */
function renderAccount(){
  const sel=document.getElementById("accSupplier");if(!sel)return;
  const sid=Number(sel.value);
  const body=document.getElementById("accBody");if(!body)return;
  if(!sid){body.innerHTML=`<div class="empty"><div class="ic">🧾</div><p>اختار مستورد</p></div>`;return;}
  const s=data.suppliers.find(x=>x.id===sid);if(!s)return;
  const from=document.getElementById("accFrom").value,to=document.getElementById("accTo").value;
  const inRange=d=>(!from||d>=from)&&(!to||d<=to);
  const oldDebt=supplierOldDebt(sid);
  const oldPaidR=supplierOldDebtPaid(sid);
  const oldRem=supplierOldDebtRemaining(sid);
  const tDel=supplierTotalDeliveries(sid);
  const tIP=supplierItemPaid(sid);
  const tItemRem=supplierItemRemaining(sid);
  const tDep=supplierDeposits(sid);
  const bal=supplierFinalBalance(sid);

  const delivs=data.deliveries.filter(d=>d.supplier_id===sid&&inRange(d.date));
  const deps=data.deposits.filter(p=>p.supplier_id===sid&&inRange(p.date));
  const ips=data.itemPayments.filter(p=>p.supplier_id===sid&&inRange(p.date));
  const oldP=data.oldDebtPayments.filter(p=>p.supplier_id===sid&&inRange(p.date));

  body.innerHTML=`
    <div class="card">
      <div class="card-h">
        <h3>🏭 ${s.name}</h3>
        <div style="display:flex;gap:8px">
          <button class="b info" onclick="shareAccount(${sid})">📤 مشاركة</button>
          <button class="b" onclick="printAccount(${sid})">🖨️ طباعة</button>
        </div>
      </div>
      <p style="font-size:12px;color:var(--mut);margin-bottom:12px">📞 ${s.phone||"-"} • 📍 ${s.address||"-"}</p>

      <!-- ✅ بطاقة المعادلة الاحترافية -->
      <div class="calc-card">
        <div style="font-size:13px;font-weight:800;color:var(--gold);margin-bottom:12px">📊 تفاصيل الحساب (المعادلة)</div>
        <div class="calc-row plus"><span class="lbl">(+) مديونية قديمة</span><span class="val">${fmt(oldDebt)} ج</span></div>
        <div class="calc-row minus"><span class="lbl">(−) مسدد من القديم</span><span class="val">${fmt(oldPaidR)} ج</span></div>
        <hr class="calc-sep">
        <div class="calc-row"><span class="lbl">(=) باقي المديونية القديمة</span><span class="val" style="color:var(--gold)">${fmt(oldRem)} ج</span></div>
        <div class="calc-row plus" style="margin-top:8px"><span class="lbl">(+) إجمالي تسليمات الشغل</span><span class="val">${fmt(tDel)} ج</span></div>
        <div class="calc-row minus"><span class="lbl">(−) سداد الشغل</span><span class="val">${fmt(tIP)} ج</span></div>
        <hr class="calc-sep">
        <div class="calc-row"><span class="lbl">(=) متبقي الشغل الجديد</span><span class="val" style="color:var(--gold)">${fmt(tItemRem)} ج</span></div>
        <div class="calc-row result"><span class="lbl">💎 الإجمالي المستحق</span><span class="val">${fmt(bal)} ج</span></div>
        <div class="calc-note">ℹ️ <b>عربونات جديدة (للعلم فقط):</b> ${fmt(tDep)} ج — لا تُخصم من المديونية</div>
      </div>
    </div>

    <div class="card">
      <div class="card-h"><h3>💳 سداد الشغل (${ips.length})</h3></div>
      <div class="tbl"><table>
        <tr><th>الشغل</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
        ${ips.slice().reverse().map(p=>`<tr><td><b>${p.item_name}</b></td><td style="color:var(--ok);font-weight:800">${fmt(p.amount)} ج</td><td>${p.note||"-"}</td><td>${p.date}</td></tr>`).join("")||'<tr><td colspan="4">لا يوجد</td></tr>'}
      </table></div>
    </div>

    <div class="card">
      <div class="card-h"><h3>💵 العربونات الجديدة (${deps.length})</h3><span class="badge info">للعلم — لا تُخصم</span></div>
      <div class="tbl"><table>
        <tr><th>الشغل</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
        ${deps.slice().reverse().map(p=>`<tr><td>${p.item_name||"-"}</td><td style="color:var(--info);font-weight:800">${fmt(p.amount)} ج</td><td>${p.note||"-"}</td><td>${p.date}</td></tr>`).join("")||'<tr><td colspan="4">لا يوجد</td></tr>'}
      </table></div>
    </div>

    <div class="card">
      <div class="card-h"><h3>📦 التسليمات (${delivs.length})</h3></div>
      <div class="tbl"><table>
        <tr><th>الشغل</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th>التاريخ</th></tr>
        ${delivs.slice().reverse().map(d=>`<tr><td>${d.name}</td><td>${fmt(d.qty)}</td><td>${fmt(d.price)}</td><td><b>${fmt(d.total)}</b></td><td>${d.date}</td></tr>`).join("")||'<tr><td colspan="5">لا يوجد</td></tr>'}
      </table></div>
    </div>

    <div class="card">
      <div class="card-h"><h3>💰 سداد القديم (${oldP.length})</h3></div>
      <div class="tbl"><table>
        <tr><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th></tr>
        ${oldP.slice().reverse().map(p=>`<tr><td>${fmt(p.amount)} ج</td><td>${p.note||"-"}</td><td>${p.date}</td></tr>`).join("")||'<tr><td colspan="3">لا يوجد</td></tr>'}
      </table></div>
    </div>`;
}

function shareAccount(sid){
  const s=data.suppliers.find(x=>x.id===sid);if(!s)return;
  let t=`🏭 أفريكانو — Africano\nكشف حساب: ${s.name}\n━━━━━━━━━━━━━━━━━━\n`;
  t+=`📊 تفاصيل الحساب:\n`;
  t+=`  (+) مديونية قديمة: ${fmt(supplierOldDebt(sid))} ج\n`;
  t+=`  (−) مسدد من القديم: ${fmt(supplierOldDebtPaid(sid))} ج\n`;
  t+=`  (=) باقي القديم: ${fmt(supplierOldDebtRemaining(sid))} ج\n`;
  t+=`  (+) تسليمات الشغل: ${fmt(supplierTotalDeliveries(sid))} ج\n`;
  t+=`  (−) سداد الشغل: ${fmt(supplierItemPaid(sid))} ج\n`;
  t+=`  (=) متبقي الشغل: ${fmt(supplierItemRemaining(sid))} ج\n`;
  t+=`━━━━━━━━━━━━━━━━━━\n`;
  t+=`💎 *الإجمالي المستحق: ${fmt(supplierFinalBalance(sid))} ج*\n`;
  t+=`━━━━━━━━━━━━━━━━━━\n`;
  t+=`ℹ️ عربونات جديدة (للعلم): ${fmt(supplierDeposits(sid))} ج\n`;
  t+=`📅 ${today()}`;
  if(navigator.share)navigator.share({title:"كشف حساب",text:t}).catch(()=>copy(t));
  else copy(t);
}
function copy(txt){
  if(navigator.clipboard)navigator.clipboard.writeText(txt).then(()=>toast("تم النسخ")).catch(()=>{});
  else{const ta=document.createElement("textarea");ta.value=txt;document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();toast("تم النسخ");}
}
function printAccount(sid){
  const s=data.suppliers.find(x=>x.id===sid);if(!s)return;
  const oldDebt=supplierOldDebt(sid),oldPaid=supplierOldDebtPaid(sid),oldRem=supplierOldDebtRemaining(sid);
  const tDel=supplierTotalDeliveries(sid),tIP=supplierItemPaid(sid),tItemRem=supplierItemRemaining(sid);
  const tDep=supplierDeposits(sid),bal=supplierFinalBalance(sid);
  const w=window.open("","_blank");
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
  <title>كشف حساب — ${s.name}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Cairo',sans-serif;background:#fff;color:#0f172a;padding:20px}
    .wrap{max-width:720px;margin:0 auto;border:2px solid #1e293b;border-radius:14px;overflow:hidden}
    .head{background:#1e293b;color:#fff;padding:22px;text-align:center;border-bottom:4px solid #f59e0b}
    .head h1{font-size:22px}
    .meta{padding:14px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:13px}
    .body{padding:18px 20px}
    .calc{background:#fffbeb;border:2px solid #f59e0b;border-radius:12px;padding:16px;margin-bottom:16px}
    .calc-title{font-size:14px;font-weight:900;color:#b45309;margin-bottom:12px;text-align:center}
    .row{display:flex;justify-content:space-between;padding:8px 0;font-size:14px}
    .row .l{color:#475569;font-weight:700}.row .v{font-weight:900}
    .row.plus .v{color:#b45309}.row.minus .v{color:#16a34a}
    .sep{border:none;border-top:1px dashed #cbd5e1;margin:6px 0}
    .result{background:#1e293b;color:#fff;border-radius:10px;padding:14px 18px;margin-top:12px;display:flex;justify-content:space-between;font-size:18px;font-weight:900}
    .note{background:#f1f5f9;border-radius:8px;padding:10px;text-align:center;font-size:12px;color:#475569;margin-top:12px}
    .foot{padding:14px 20px;background:#1e293b;color:#fff;text-align:center;font-size:11px}
    @media print{body{padding:0}.wrap{border:none;border-radius:0}}
  </style></head><body><div class="wrap">
  <div class="head"><h1>🏭 أفريكانو — Africano</h1><p style="font-size:12px;opacity:.9">كشف حساب مستورد</p></div>
  <div class="meta"><div>👤 <b>${s.name}</b></div><div>📞 ${s.phone||"-"}</div><div>📅 ${today()}</div></div>
  <div class="body">
    <div class="calc">
      <div class="calc-title">📊 تفاصيل الحساب</div>
      <div class="row plus"><span class="l">(+) مديونية قديمة</span><span class="v">${fmt(oldDebt)} ج</span></div>
      <div class="row minus"><span class="l">(−) مسدد من القديم</span><span class="v">${fmt(oldPaid)} ج</span></div>
      <hr class="sep">
      <div class="row"><span class="l">(=) باقي القديم</span><span class="v">${fmt(oldRem)} ج</span></div>
      <div class="row plus"><span class="l">(+) تسليمات الشغل</span><span class="v">${fmt(tDel)} ج</span></div>
      <div class="row minus"><span class="l">(−) سداد الشغل</span><span class="v">${fmt(tIP)} ج</span></div>
      <hr class="sep">
      <div class="row"><span class="l">(=) متبقي الشغل</span><span class="v">${fmt(tItemRem)} ج</span></div>
      <div class="result"><span>💎 الإجمالي المستحق</span><span>${fmt(bal)} ج</span></div>
      <div class="note">ℹ️ عربونات جديدة (للعلم فقط): <b>${fmt(tDep)} ج</b> — لا تُخصم</div>
    </div>
  </div>
  <div class="foot">📅 ${today()}</div></div>
  <button onclick="window.print()" style="display:block;width:100%;max-width:720px;margin:16px auto 0;padding:12px;background:#1e293b;color:#fff;border:none;border-radius:10px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:800;cursor:pointer">🖨️ طباعة</button>
  <script>window.onload=()=>setTimeout(()=>window.print(),400);<\/script>
  </body></html>`);
  w.document.close();
}

/* ============ حفظ التعديلات ============ */
function saveEdit(){
  const {type,id}=editCtx;if(!type)return;
  try{
    if(type==="supplier"){
      const s=data.suppliers.find(x=>x.id===id);
      s.name=document.getElementById("e1").value.trim();
      s.phone=document.getElementById("e2").value.trim();
      s.address=document.getElementById("e3").value.trim();
      s.note=document.getElementById("e4").value.trim();
      s.old_debt=Number(document.getElementById("e5").value)||0;
    }else if(type==="delivery"){
      const d=data.deliveries.find(x=>x.id===id);
      d.supplier_id=Number(document.getElementById("ed1").value);
      d.name=document.getElementById("ed2").value.trim();
      d.qty=Number(document.getElementById("ed3").value)||d.qty;
      d.price=Number(document.getElementById("ed4").value)||d.price;
      d.total=d.qty*d.price;
      d.date=document.getElementById("ed5").value;
      d.note=document.getElementById("ed6").value;
    }else if(type==="deposit"){
      const d=data.deposits.find(x=>x.id===id);
      d.supplier_id=Number(document.getElementById("ed1").value);
      d.item_name=document.getElementById("ed2").value.trim();
      d.amount=Number(document.getElementById("ed3").value)||d.amount;
      d.date=document.getElementById("ed4").value;
      d.note=document.getElementById("ed5").value;
    }else if(type==="ip"){
      const p=data.itemPayments.find(x=>x.id===id);
      p.supplier_id=Number(document.getElementById("ed1").value);
      p.item_name=document.getElementById("ed2").value.trim();
      p.amount=Number(document.getElementById("ed3").value)||p.amount;
      p.date=document.getElementById("ed4").value;
      p.note=document.getElementById("ed5").value;
    }else if(type==="oldPay"){
      const p=data.oldDebtPayments.find(x=>x.id===id);
      p.supplier_id=Number(document.getElementById("ed1").value);
      p.amount=Number(document.getElementById("ed2").value)||p.amount;
      p.date=document.getElementById("ed3").value;
      p.note=document.getElementById("ed4").value;
    }
    save();closeEditModal();boot();toast("تم حفظ التعديل");
  }catch(err){console.error(err);toast("حدث خطأ","err");}
}

/* ============ Modal ============ */
function openModal(t,b,cb){
  confirmCb=cb;
  document.getElementById("mTitle").textContent=t;
  document.getElementById("mBody").innerHTML=b;
  const el=document.getElementById("mActions");el.innerHTML="";
  if(cb){
    const ok=document.createElement("button");ok.className="gold-btn danger";ok.textContent="تأكيد";
    ok.onclick=()=>{const c=confirmCb;confirmCb=null;closeModal();if(c)c();};
    const cancel=document.createElement("button");cancel.className="g-btn";cancel.textContent="إلغاء";
    cancel.onclick=closeModal;
    el.appendChild(ok);el.appendChild(cancel);
  }else{
    const close=document.createElement("button");close.className="g-btn";close.textContent="إغلاق";
    close.onclick=closeModal;
    el.appendChild(close);
  }
  document.getElementById("mbg").classList.add("show");
}
function closeModal(){confirmCb=null;document.getElementById("mbg").classList.remove("show");}
function openEditModal(t,b,type,id){
  editCtx={type,id};
  document.getElementById("eTitle").textContent=t;
  document.getElementById("eBody").innerHTML=b;
  document.getElementById("ebg").classList.add("show");
}
function closeEditModal(){document.getElementById("ebg").classList.remove("show");editCtx={type:null,id:null};}

/* ============ Backup ============ */
function backupData(){
  const blob=new Blob([JSON.stringify({version:"3.0",date:new Date().toISOString(),data},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;a.download=`africano_backup_${today()}.json`;a.click();
  URL.revokeObjectURL(url);toast("تم التصدير");
}
function restoreData(event){
  const f=event.target.files[0];if(!f)return;
  const r=new FileReader();
  r.onload=ev=>{
    try{
      const p=JSON.parse(ev.target.result),nd=p.data||p;
      if(!nd.suppliers)return toast("ملف غير صالح","err");
      openModal("استرجاع نسخة","سيتم استبدال البيانات",()=>{
        data=nd;load();save();boot();toast("تم الاسترجاع");
      });
    }catch(err){toast("خطأ في الملف","err");}
  };
  r.readAsText(f);event.target.value="";
}
function wipeAll(){
  openModal("حذف كل البيانات","⚠️ سيتم حذف كل شيء نهائياً؟",()=>{
    data={suppliers:[],deliveries:[],deposits:[],itemPayments:[],oldDebtPayments:[],nextId:{sup:1,del:1,dep:1,ip:1,oldPay:1}};
    save();boot();toast("تم الحذف");
  });
}
function renderBackupsList(){
  const el=document.getElementById("backupsList");if(!el)return;
  const list=JSON.parse(localStorage.getItem(BK)||"[]");
  if(!list.length){el.innerHTML=`<div class="empty"><div class="ic">💾</div><p>لا توجد نسخ تلقائية</p></div>`;return;}
  el.innerHTML=`<div class="tbl"><table>
    <tr><th>#</th><th>التاريخ</th><th>الإجراء</th></tr>
    ${list.slice().reverse().map((b,i)=>`<tr>
      <td>${list.length-i}</td><td>${new Date(b.date).toLocaleString("ar-EG")}</td>
      <td><button class="b info" onclick="restoreBackup(${b.id})">🔄 استرجاع</button></td>
    </tr>`).join("")}
  </table></div>`;
}
function restoreBackup(id){
  const list=JSON.parse(localStorage.getItem(BK)||"[]");
  const b=list.find(x=>x.id===id);if(!b)return;
  openModal("استرجاع نسخة",`استرجاع نسخة ${new Date(b.date).toLocaleString("ar-EG")}؟`,()=>{
    data=JSON.parse(JSON.stringify(b.data));save();boot();toast("تم الاسترجاع");
  });
}

/* ============ Auto-login ============ */
window.addEventListener("load",()=>{
  load();
  if(localStorage.getItem(LOG)==="1"){
    document.getElementById("login").style.display="none";
    document.getElementById("app").style.display="block";
    boot();
  }
});