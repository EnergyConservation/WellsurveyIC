const STORAGE_KEY = 'barangay_water_access_records_v1';
const THEME_KEY = 'barangay_water_access_theme_v1';
let records = [];
let currentPhotoData = '';
let deferredPrompt = null;

const fieldIds = [
  'name','surveyDate','district','barangay','zone','drinkingSource','cookingSource',
  'hygieneBathing','hygieneHandwashing','hygieneLaundry','numberOfTabay','normalLevel','presentLevel',
  'householdCount','familyCount','remarks','interviewer','gpsLat','gpsLng','photoName'
];

const tableHeaders = [
  ['name','Name'], ['surveyDate','Date/Time'], ['district','District'], ['barangay','Barangay'], ['zone','Zone'],
  ['drinkingSource','Drinking Source'], ['cookingSource','Cooking Source'], ['hygieneBathing','Bathing'],
  ['hygieneHandwashing','Hand Washing'], ['hygieneLaundry','Laundry'], ['wellType','Well Type'],
  ['assessmentStatus','Assessment Status'], ['numberOfTabay','No. of Tabay'], ['normalLevel','Normal Level'],
  ['presentLevel','Present Level'], ['rechargeTabay','Recharge Tabay'], ['rechargeLiters','Recharge Liters'],
  ['aboveGround','Above Ground'], ['openWell','Open'], ['publicAccess','Public Access'],
  ['householdCount','Households'], ['familyCount','Families'], ['activities','Activities'], ['interviewer','Interviewer'], ['gps','GPS']
];

function byId(id){ return document.getElementById(id); }
function getValue(id){ const el = byId(id); return el ? el.value.trim() : ''; }
function setValue(id, value){ const el = byId(id); if(el) el.value = value ?? ''; }
function getNum(id){ const n = parseFloat(getValue(id)); return Number.isFinite(n) ? n : 0; }
function checkedValues(name){ return Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map(el => el.value); }
function radioValue(name){ const el = document.querySelector(`input[name="${name}"]:checked`); return el ? el.value : ''; }
function setCheckedGroup(name, values){
  const list = Array.isArray(values) ? values : [];
  document.querySelectorAll(`input[name="${name}"]`).forEach(el => { el.checked = list.includes(el.value); });
}
function setRadio(name, value){
  document.querySelectorAll(`input[name="${name}"]`).forEach(el => { el.checked = el.value === value; });
}
function escapeHTML(value){ return String(value ?? '').replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch])); }
function csvCell(value){
  const v = String(value ?? '');
  return /[",\n]/.test(v) ? '"' + v.replace(/"/g,'""') + '"' : v;
}
function downloadBlob(blob, filename){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function localDateTimeValue(date = new Date()){
  const pad = n => String(n).padStart(2,'0');
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function formatDateTime(value){
  if(!value) return '';
  const d = new Date(value);
  if(Number.isNaN(d.getTime())) return String(value).replace('T',' ');
  return d.toLocaleString(undefined, {year:'numeric', month:'short', day:'2-digit', hour:'numeric', minute:'2-digit'});
}
function formatNumber(value, decimals = 0){
  const n = Number(value) || 0;
  return n.toLocaleString(undefined, {maximumFractionDigits: decimals, minimumFractionDigits: decimals});
}
function calculate(){
  const normal = getNum('normalLevel');
  const present = getNum('presentLevel');
  const rechargeTabay = Math.max(normal - present, 0);
  const rechargeLiters = rechargeTabay * 200;
  let status = 'No data';
  if(normal > 0 || present > 0){
    if(rechargeTabay <= 0) status = 'Normal / Full';
    else if(present <= 0) status = 'Empty / Needs immediate recharge';
    else status = 'Needs Recharge';
  }
  byId('rechargeTabayDisplay').textContent = `${formatNumber(rechargeTabay, 2)} Tabay`;
  byId('rechargeLitersDisplay').textContent = `${formatNumber(rechargeLiters, 0)} L`;
  byId('levelStatusDisplay').textContent = status;
  return {rechargeTabay, rechargeLiters, levelStatus: status};
}
function collectRecord(){
  const computed = calculate();
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    savedAt: new Date().toISOString(),
    name: getValue('name'),
    surveyDate: getValue('surveyDate'),
    district: getValue('district'),
    barangay: getValue('barangay'),
    zone: getValue('zone'),
    drinkingSource: getValue('drinkingSource'),
    cookingSource: getValue('cookingSource'),
    hygieneBathing: getValue('hygieneBathing'),
    hygieneHandwashing: getValue('hygieneHandwashing'),
    hygieneLaundry: getValue('hygieneLaundry'),
    wellType: checkedValues('wellType'),
    assessmentStatus: checkedValues('assessmentStatus'),
    numberOfTabay: getNum('numberOfTabay'),
    normalLevel: getNum('normalLevel'),
    presentLevel: getNum('presentLevel'),
    rechargeTabay: computed.rechargeTabay,
    rechargeLiters: computed.rechargeLiters,
    levelStatus: computed.levelStatus,
    aboveGround: radioValue('aboveGround'),
    openWell: radioValue('openWell'),
    publicAccess: radioValue('publicAccess'),
    householdCount: getNum('householdCount'),
    familyCount: getNum('familyCount'),
    activities: checkedValues('activities'),
    remarks: getValue('remarks'),
    interviewer: getValue('interviewer'),
    gpsLat: getValue('gpsLat'),
    gpsLng: getValue('gpsLng'),
    photoName: getValue('photoName'),
    photoData: currentPhotoData,
    signatureData: getSignatureData()
  };
}
function saveRecords(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  renderAll();
}
function loadRecords(){
  try{ records = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch(e){ records = []; }
  renderAll();
}
function saveRecord(){
  const rec = collectRecord();
  records.unshift(rec);
  saveRecords();
  alert('Record saved offline on this device.');
  showTab('recordsPane');
}
function deleteRecord(id){
  if(!confirm('Delete this record?')) return;
  records = records.filter(r => r.id !== id);
  saveRecords();
}
function deleteAll(){
  if(!records.length) return alert('No records to delete.');
  if(confirm('Delete all saved records?')){ records = []; saveRecords(); }
}
function clearForm(){
  fieldIds.forEach(id => setValue(id,''));
  ['wellType','assessmentStatus','activities'].forEach(name => setCheckedGroup(name, []));
  ['aboveGround','openWell','publicAccess'].forEach(name => setRadio(name, ''));
  currentPhotoData = '';
  byId('photoPreview').removeAttribute('src');
  clearSignature();
  calculate();
}
function recordValue(rec, key){
  if(key === 'surveyDate') return formatDateTime(rec.surveyDate);
  if(key === 'wellType' || key === 'assessmentStatus' || key === 'activities') return (rec[key] || []).join(', ');
  if(key === 'gps') return rec.gpsLat && rec.gpsLng ? `${rec.gpsLat}, ${rec.gpsLng}` : '';
  if(key === 'rechargeTabay') return `${formatNumber(rec.rechargeTabay, 2)} Tabay`;
  if(key === 'rechargeLiters') return `${formatNumber(rec.rechargeLiters, 0)} L`;
  return rec[key] ?? '';
}
function renderRecords(){
  const cards = byId('recordCards');
  const thead = document.querySelector('#recordsTable thead');
  const tbody = document.querySelector('#recordsTable tbody');
  if(!records.length){
    cards.innerHTML = '<div class="notice">No saved records yet.</div>';
    thead.innerHTML = '';
    tbody.innerHTML = '';
    return;
  }
  cards.innerHTML = records.map(rec => `
    <article class="record-card">
      <h3>${escapeHTML(rec.name || 'Unnamed respondent')}</h3>
      <p class="sub">${escapeHTML(formatDateTime(rec.surveyDate))} • ${escapeHTML(rec.barangay || 'No barangay')}</p>
      <div class="record-meta">
        <div class="record-item"><span>District</span><strong>${escapeHTML(rec.district || '—')}</strong></div>
        <div class="record-item"><span>Zone</span><strong>${escapeHTML(rec.zone || '—')}</strong></div>
        <div class="record-item"><span>Well Type</span><strong>${escapeHTML((rec.wellType || []).join(', ') || '—')}</strong></div>
        <div class="record-item"><span>Recharge</span><strong>${formatNumber(rec.rechargeTabay,2)} Tabay</strong></div>
        <div class="record-item"><span>Households</span><strong>${formatNumber(rec.householdCount)}</strong></div>
        <div class="record-item"><span>Families</span><strong>${formatNumber(rec.familyCount)}</strong></div>
      </div>
      <div class="record-actions">
        <button type="button" onclick="printRecord('${rec.id}')">Print</button>
        <button type="button" class="secondary" onclick="copyGps('${rec.id}')">GPS</button>
        <button type="button" class="danger" onclick="deleteRecord('${rec.id}')">Delete</button>
      </div>
    </article>
  `).join('');
  thead.innerHTML = '<tr>' + tableHeaders.map(([,label]) => `<th>${escapeHTML(label)}</th>`).join('') + '<th>Action</th></tr>';
  tbody.innerHTML = records.map(rec => '<tr>' + tableHeaders.map(([key]) => `<td>${escapeHTML(recordValue(rec,key))}</td>`).join('') + `<td><button type="button" class="danger small-btn" onclick="deleteRecord('${rec.id}')">Delete</button></td></tr>`).join('');
}
function renderDashboard(){
  const totalHouseholds = records.reduce((sum,r) => sum + (+r.householdCount || 0), 0);
  const totalFamilies = records.reduce((sum,r) => sum + (+r.familyCount || 0), 0);
  const shallow = records.filter(r => (r.wellType || []).includes('Shallow well')).length;
  const deep = records.filter(r => (r.wellType || []).includes('Deep well')).length;
  const recharge = records.reduce((sum,r) => sum + (+r.rechargeTabay || 0), 0);
  byId('dashRecords').textContent = formatNumber(records.length);
  byId('dashHouseholds').textContent = formatNumber(totalHouseholds);
  byId('dashFamilies').textContent = formatNumber(totalFamilies);
  byId('dashShallow').textContent = formatNumber(shallow);
  byId('dashDeep').textContent = formatNumber(deep);
  byId('dashRecharge').textContent = `${formatNumber(recharge,2)} Tabay`;
}
function renderAll(){ renderRecords(); renderDashboard(); updateOfflineStatus(); }
function exportCSV(){
  if(!records.length) return alert('No records to export.');
  const header = tableHeaders.map(([,label]) => label);
  const rows = records.map(rec => tableHeaders.map(([key]) => recordValue(rec,key)));
  const csv = [header, ...rows].map(row => row.map(csvCell).join(',')).join('\n');
  downloadBlob(new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8;'}), 'barangay-water-access-survey.csv');
}
function exportExcel(){
  if(!records.length) return alert('No records to export.');
  const headerHtml = tableHeaders.map(([,label]) => `<th>${escapeHTML(label)}</th>`).join('');
  const rowHtml = records.map(rec => '<tr>' + tableHeaders.map(([key]) => `<td>${escapeHTML(recordValue(rec,key))}</td>`).join('') + '</tr>').join('');
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>body{font-family:Arial}table{border-collapse:collapse}th,td{border:1px solid #777;padding:6px;white-space:nowrap}th{background:#dcfce7}.title{font-size:18px;font-weight:bold;background:#bbf7d0}</style></head><body><table><tr><td class="title" colspan="${tableHeaders.length}">Barangay Survey on Water Access</td></tr><tr>${headerHtml}</tr>${rowHtml}</table></body></html>`;
  const dateCode = new Date().toISOString().slice(0,10);
  downloadBlob(new Blob(['\ufeff' + html], {type:'application/vnd.ms-excel;charset=utf-8;'}), `barangay-water-access-${dateCode}.xls`);
}
function tickClock(){
  const now = new Date();
  byId('digitalClock').textContent = now.toLocaleTimeString(undefined, {hour:'2-digit', minute:'2-digit', second:'2-digit'});
  byId('digitalDate').textContent = now.toLocaleDateString(undefined, {weekday:'long', year:'numeric', month:'long', day:'numeric'});
}
function updateOfflineStatus(){
  const el = byId('offlineStatus');
  if(!el) return;
  el.textContent = navigator.onLine ? 'Online mode. Records still save offline first on this device.' : 'Offline mode. You can keep saving records and export later.';
}
function showTab(id){
  document.querySelectorAll('.tab').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === id));
  document.querySelectorAll('.tabpane').forEach(pane => pane.classList.toggle('active', pane.id === id));
}
function resizeImageFile(file, maxWidth = 900, maxHeight = 900, quality = 0.78){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unable to load image.'));
      img.onload = () => {
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const width = Math.round(img.width * ratio);
        const height = Math.round(img.height * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
async function handlePhoto(event){
  const file = event.target.files[0];
  if(!file) return;
  setValue('photoName', file.name);
  try{ currentPhotoData = await resizeImageFile(file); }
  catch(e){ currentPhotoData = ''; }
  if(currentPhotoData) byId('photoPreview').src = currentPhotoData;
}
function detectGPS(){
  if(!navigator.geolocation) return alert('GPS is not supported on this device.');
  byId('gpsBtn').disabled = true;
  byId('gpsBtn').textContent = 'Detecting...';
  navigator.geolocation.getCurrentPosition(pos => {
    setValue('gpsLat', pos.coords.latitude.toFixed(6));
    setValue('gpsLng', pos.coords.longitude.toFixed(6));
    byId('gpsBtn').disabled = false;
    byId('gpsBtn').textContent = 'Detect GPS';
  }, err => {
    alert('Unable to detect GPS. You can enter coordinates manually.');
    byId('gpsBtn').disabled = false;
    byId('gpsBtn').textContent = 'Detect GPS';
  }, {enableHighAccuracy:true, timeout:15000, maximumAge:600000});
}
function copyGps(id){
  const rec = records.find(r => r.id === id);
  if(!rec || !rec.gpsLat || !rec.gpsLng) return alert('No GPS coordinate saved for this record.');
  const text = `${rec.gpsLat}, ${rec.gpsLng}`;
  navigator.clipboard?.writeText(text).then(() => alert('GPS copied: ' + text)).catch(() => alert(text));
}
function buildPrintHTML(rec){
  const box = val => val ? '☑' : '☐';
  const has = (arr, value) => (arr || []).includes(value);
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Barangay Survey on Water Access</title><style>
    body{font-family:Arial,Helvetica,sans-serif;color:#111;padding:24px;background:#fff}.page{max-width:820px;margin:0 auto;border:2px solid #111;padding:24px}.head{text-align:center;line-height:1.25}.seal{width:74px;height:74px;border-radius:50%;object-fit:contain;display:block;margin:0 auto 8px;background:#fff}.banner{background:#166534;color:#fff;text-align:center;font-weight:900;font-size:28px;padding:10px;margin:22px -24px 22px}.line{border-bottom:1px solid #111;min-width:120px;display:inline-block;padding:0 8px}.row{display:flex;gap:18px;flex-wrap:wrap;margin:14px 0;font-size:20px}.item{flex:1}.label{font-weight:bold}.checkrow{text-align:center;font-size:22px;margin:16px 0}.remarks{min-height:90px;border-bottom:1px solid #111;white-space:pre-wrap}.signature{display:block;max-width:260px;max-height:100px;margin-left:auto}.right{text-align:right}.small{font-size:14px}@media print{body{padding:0}.page{border:0}}
  </style></head><body><div class="page">
    <div class="head"><img class="seal" src="iloilo_city_logo.png" alt="City of Iloilo official seal"><div>Republic of the Philippines</div><strong>CITY GOVERNMENT OF ILOILO</strong><br><strong>OFFICE OF THE CITY ENVIRONMENT AND NATURAL RESOURCES OFFICER</strong><br><span class="small">4/F, City Hall Bldg., Plaza Libertad, Iloilo City</span></div>
    <div class="banner">BARANGAY SURVEY ON WATER ACCESS</div>
    <div class="row"><div class="item"><span class="label">Name:</span> <span class="line">${escapeHTML(rec.name)}</span></div><div><span class="label">Date:</span> <span class="line">${escapeHTML(formatDateTime(rec.surveyDate))}</span></div></div>
    <div class="row"><div class="item"><span class="label">District:</span> <span class="line">${escapeHTML(rec.district)}</span></div><div class="item"><span class="label">Barangay:</span> <span class="line">${escapeHTML(rec.barangay)}</span></div><div><span class="label">Zone:</span> <span class="line">${escapeHTML(rec.zone)}</span></div></div>
    <div class="row"><div><span class="label">Water Source:</span></div><div class="item">Drinking <span class="line">${escapeHTML(rec.drinkingSource)}</span></div><div class="item">Cooking <span class="line">${escapeHTML(rec.cookingSource)}</span></div></div>
    <div class="row"><span class="label">Hygiene Practices:</span> Bathing <span class="line">${escapeHTML(rec.hygieneBathing)}</span> Hand washing <span class="line">${escapeHTML(rec.hygieneHandwashing)}</span> Laundry <span class="line">${escapeHTML(rec.hygieneLaundry)}</span></div>
    <div class="checkrow"><span class="label">Water Assessment:</span><br>Shallow well: ${box(has(rec.wellType,'Shallow well'))} &nbsp;&nbsp;&nbsp; Deep well: ${box(has(rec.wellType,'Deep well'))}</div>
    <div class="checkrow">Public: ${box(has(rec.assessmentStatus,'Public'))} &nbsp;&nbsp;&nbsp; Private: ${box(has(rec.assessmentStatus,'Private'))} &nbsp;&nbsp;&nbsp; Condemned: ${box(has(rec.assessmentStatus,'Condemned'))}</div>
    <div class="row"><div>No. of Tabay: <span class="line">${escapeHTML(rec.numberOfTabay)}</span></div><div>Normal level: <span class="line">${escapeHTML(rec.normalLevel)}</span></div><div>Present level: <span class="line">${escapeHTML(rec.presentLevel)}</span></div></div>
    <div class="row"><div>Recharge Needed: <span class="line">${formatNumber(rec.rechargeTabay,2)} Tabay / ${formatNumber(rec.rechargeLiters,0)} L</span></div></div>
    <div class="checkrow">Above Ground: Yes ${box(rec.aboveGround==='Yes')} &nbsp; No ${box(rec.aboveGround==='No')}<br>Open: Yes ${box(rec.openWell==='Yes')} &nbsp; No ${box(rec.openWell==='No')}<br>Public access: Yes ${box(rec.publicAccess==='Yes')} &nbsp; No ${box(rec.publicAccess==='No')}</div>
    <div class="row"><div>No. of Household: <span class="line">${escapeHTML(rec.householdCount)}</span></div><div>No. of Family: <span class="line">${escapeHTML(rec.familyCount)}</span></div></div>
    <div class="checkrow"><span class="label">Activities on Site:</span> Laundry ${box(has(rec.activities,'Laundry'))} &nbsp;&nbsp; Washing ${box(has(rec.activities,'Washing'))} &nbsp;&nbsp; Bathing ${box(has(rec.activities,'Bathing'))}</div>
    <div><span class="label">Remarks:</span><div class="remarks">${escapeHTML(rec.remarks)}</div></div>
    ${rec.signatureData ? `<img class="signature" src="${rec.signatureData}" alt="Signature">` : ''}
    <div class="right"><span class="label">Name of Interviewer:</span> <span class="line">${escapeHTML(rec.interviewer)}</span><br>Signature __________________</div>
  </div><script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`;
}
function printRecord(id){
  const rec = records.find(r => r.id === id);
  if(!rec) return;
  const win = window.open('', '_blank', 'width=900,height=800');
  if(!win) return alert('Popup blocked. Please allow popups to print.');
  win.document.write(buildPrintHTML(rec));
  win.document.close();
}
function printCurrent(){
  const rec = collectRecord();
  const win = window.open('', '_blank', 'width=900,height=800');
  if(!win) return alert('Popup blocked. Please allow popups to print.');
  win.document.write(buildPrintHTML(rec));
  win.document.close();
}

// Signature canvas
const sig = {drawing:false, dirty:false};
function initSignature(){
  const canvas = byId('signatureCanvas');
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#111827';
  function point(evt){
    const rect = canvas.getBoundingClientRect();
    const e = evt.touches ? evt.touches[0] : evt;
    return {x:(e.clientX - rect.left) * (canvas.width / rect.width), y:(e.clientY - rect.top) * (canvas.height / rect.height)};
  }
  function start(evt){evt.preventDefault(); sig.drawing = true; sig.dirty = true; const p = point(evt); ctx.beginPath(); ctx.moveTo(p.x,p.y);}
  function move(evt){if(!sig.drawing) return; evt.preventDefault(); const p = point(evt); ctx.lineTo(p.x,p.y); ctx.stroke();}
  function end(){sig.drawing = false;}
  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  canvas.addEventListener('touchstart', start, {passive:false});
  canvas.addEventListener('touchmove', move, {passive:false});
  canvas.addEventListener('touchend', end);
}
function clearSignature(){
  const canvas = byId('signatureCanvas');
  if(!canvas) return;
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  sig.dirty = false;
}
function getSignatureData(){
  const canvas = byId('signatureCanvas');
  return sig.dirty && canvas ? canvas.toDataURL('image/png') : '';
}
function applyTheme(isDark){
  document.body.classList.toggle('dark-mode', !!isDark);
  byId('themeBtn').textContent = isDark ? '☀️ Light' : '🌙 Dark';
  localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
}
function init(){
  document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => showTab(btn.dataset.tab)));
  fieldIds.forEach(id => { const el = byId(id); if(el) el.addEventListener('input', calculate); });
  ['wellType','assessmentStatus','activities','aboveGround','openWell','publicAccess'].forEach(name => {
    document.querySelectorAll(`input[name="${name}"]`).forEach(el => el.addEventListener('change', calculate));
  });
  byId('dateNowBtn').addEventListener('click', () => setValue('surveyDate', localDateTimeValue()));
  byId('saveBtn').addEventListener('click', saveRecord);
  byId('clearBtn').addEventListener('click', clearForm);
  byId('printCurrentBtn').addEventListener('click', printCurrent);
  byId('gpsBtn').addEventListener('click', detectGPS);
  byId('photoBtn').addEventListener('click', () => byId('photoInput').click());
  byId('photoInput').addEventListener('change', handlePhoto);
  byId('exportCsvBtn').addEventListener('click', exportCSV);
  byId('exportExcelBtn').addEventListener('click', exportExcel);
  byId('deleteAllBtn').addEventListener('click', deleteAll);
  byId('clearSignatureBtn').addEventListener('click', clearSignature);
  byId('themeBtn').addEventListener('click', () => applyTheme(!document.body.classList.contains('dark-mode')));
  byId('installBtn').addEventListener('click', async () => {
    if(deferredPrompt){ deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; }
    else alert('To install: open in Chrome/Edge and choose Add to Home Screen or Install App.');
  });
  window.addEventListener('online', updateOfflineStatus);
  window.addEventListener('offline', updateOfflineStatus);
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); deferredPrompt = event; });
  if('serviceWorker' in navigator){ window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {})); }
  initSignature();
  applyTheme(localStorage.getItem(THEME_KEY) === 'dark');
  setInterval(tickClock, 1000);
  tickClock();
  calculate();
  loadRecords();
}
init();
