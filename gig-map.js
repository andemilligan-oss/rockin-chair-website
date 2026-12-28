(async()=>{"use strict";
const all=window.ROCKIN_GIGS||[], $=id=>document.getElementById(id);
const slots=new Set(all.flatMap(v=>v.gigs.map(g=>g.slot).filter(Boolean)));
const dateStore="rockin-chair-gig-dates-v1";
const today=new Date().toISOString().slice(0,10);
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>="2018-01-01"&&d<=today&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const cleanDates=obj=>Object.fromEntries(Object.entries(obj||{}).filter(([k,v])=>slots.has(k)&&validDate(v)));
let publishedDates={},draftDates={},storageWorks=true,datesLoaded=false;
try{const r=await fetch("gig-dates.json",{cache:"no-cache",signal:AbortSignal.timeout(6000)});if(r.ok){publishedDates=cleanDates(await r.json());datesLoaded=true}}catch{}
try{draftDates=cleanDates(JSON.parse(localStorage.getItem(dateStore)||"{}"))}catch{storageWorks=false}
function applyDates(){for(const v of all)for(const g of v.gigs)if(g.slot)g.date=draftDates[g.slot]||publishedDates[g.slot]||""}
function refreshYears(){const select=$("year"),previous=select.value;select.replaceChildren(new Option("Alle Jahre",""));const years=[...new Set(all.flatMap(v=>v.gigs.map(g=>g.date||g.month).filter(Boolean).map(d=>d.slice(0,4))))].sort().reverse();for(const y of years)select.append(new Option(y,y));select.value=years.includes(previous)?previous:"";buildTimeline(years.slice().reverse())}
function buildTimeline(years){const host=$("timeline-years");host.replaceChildren();let dated=all.flatMap(v=>v.gigs).filter(g=>!g.pending&&(g.date||g.month)),counts=Object.fromEntries(years.map(y=>[y,dated.filter(g=>(g.date||g.month).startsWith(y)).length])),max=Math.max(1,...Object.values(counts));
 for(const y of ["",...years]){const b=document.createElement("button");b.type="button";b.className="timeline-year"+(!y?" timeline-all":"");b.dataset.year=y;b.setAttribute("aria-label",y?y+": "+counts[y]+" Auftritte":"Alle Jahre");b.title=y?counts[y]+" dokumentierte Auftritte in "+y:"Alle Auftritte einschließlich offener Daten";const label=document.createElement("span");label.className="timeline-label";label.textContent=y||"Alle";b.append(label);if(y){const bar=document.createElement("span");bar.className="timeline-bar";const fill=document.createElement("i");fill.style.width=(100*counts[y]/max)+"%";bar.append(fill);b.append(bar)}b.addEventListener("click",()=>{$("year").value=y;refresh(true)});host.append(b)}
 syncTimeline()}
function syncTimeline(){const year=$("year").value;for(const b of $("timeline-years").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.year===year))}

function saveDrafts(){try{localStorage.setItem(dateStore,JSON.stringify(draftDates));storageWorks=true}catch{storageWorks=false}}
function saveDate(slot,value){if(value)draftDates[slot]=value;else delete draftDates[slot];saveDrafts();applyDates();refreshYears();$("year").value="";refresh(false)}
function exportDates(){const u=URL.createObjectURL(new Blob([JSON.stringify({...publishedDates,...draftDates},null,2)+"\n"],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="gig-dates.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
applyDates();refreshYears();
const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalize=s=>String(s).toLocaleLowerCase("de").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ß/g,"ss");
const dateText=d=>d?d.split("-").reverse().join("."):"Datum offen";
const gigKey=g=>g?.slot||g?.date;
const gigDateText=g=>g.date?dateText(g.date):g.month?new Date(g.month+"-15T12:00:00").toLocaleDateString("de-DE",{month:"long",year:"numeric"})+" · Tag offen":"Datum offen";
const gigLabel=g=>gigDateText(g)+(!g.date&&!g.month&&g.slot?" · Auftritt "+g.slot.split("-").at(-1):"");
const latestDate=v=>v.gigs.filter(g=>!g.pending&&(g.date||g.month)).map(g=>g.date||g.month).sort().at(-1)||"";
const countText=n=>n===1?"1 Auftritt":n+" Auftritte";
const precisionText=v=>({venue:"Spielstätte",approx:"Ungefähre Lage der Spielstätte",town:"Ungefährer Ort · genaue Spielstätte nicht dokumentiert",uncertain:"Ortszuordnung noch zu bestätigen"})[v.precision];
let map,group,leaderGroup,markers=new Map(),filtered=[],selected=null,currentGig=null,renderVersion=0,localUrl=null,dbPromise=null,layoutFrame=0;
function dockHeight(){const el=document.querySelector(".map-controls");return el?el.getBoundingClientRect().height+18:65}
function mapPadding(){const mobile=map.getSize().x<600;return {paddingTopLeft:[mobile?24:35,Math.min(map.getSize().y-90,dockHeight()+pinSize()[1]+10)],paddingBottomRight:[mobile?24:35,42],maxZoom:13,animate:false}}
function fitMap(){if(!map)return;let p=filtered.map(v=>[v.lat,v.lng]);if(!p.length){map.setView([51.21,13.74],9);return}map.fitBounds(p,mapPadding());schedulePins()}
function fitRegion(){if(!map)return;closeDetailPanel();closeVenues();let p=filtered.filter(v=>v.lat>=50.85&&v.lat<=51.60&&v.lng>=13.17&&v.lng<=14.16).map(v=>[v.lat,v.lng]);if(!p.length){fitMap();return}map.fitBounds(p,mapPadding());schedulePins()}
function pinSize(){const small=map&&map.getSize().x<600,z=map?map.getZoom():9;const w=z>=13?(small?36:42):z>=10?(small?30:36):(small?26:31);return [w,Math.round(w*1.5)]}
function schedulePins(){if(!map||layoutFrame)return;layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;arrangePins()})}
// At overview scales one physical pin per venue, never a numbered cluster.
// Place only colliding pins slightly apart in screen space; leaders retain their true coordinate.
function arrangePins(){
 if(!map||!leaderGroup)return;
 leaderGroup.clearLayers();
 const [w,h]=pinSize(),size=map.getSize(),used=[],base=filtered.map(v=>({v,mark:markers.get(v.id),a:map.latLngToContainerPoint([v.lat,v.lng])})).filter(x=>x.mark);
 const gapX=w*.91,gapY=h*.81,step=Math.max(9,w*.38),safeTop=Math.min(size.y-60,dockHeight()+h+3),light=$("atlas").classList.contains("light-map");
 function conflicts(p){return used.some(q=>Math.abs(p.x-q.x)<gapX&&Math.abs(p.y-q.y)<gapY)}
 function inView(p){return p.x>=0&&p.x<=size.x&&p.y>=0&&p.y<=size.y}
 function fits(p,constrain){return !conflicts(p)&&(!constrain||(p.x>=w/2+5&&p.x<=size.x-w/2-5&&p.y>=safeTop&&p.y<=size.y-30))}
 for(const x of base)x.crowd=base.reduce((n,y)=>n+(x!==y&&x.a.distanceTo(y.a)<h*1.4?1:0),0);
 base.sort((a,b)=>a.crowd-b.crowd||a.v.id.localeCompare(b.v.id));
 for(const {v,mark,a} of base){
  const constrain=inView(a);let p=a;
  if(!fits(p,constrain)){
   let found=false;
   for(let ring=1;ring<=26&&!found;ring++){
    let radius=ring*step,n=Math.max(8,Math.ceil(2*Math.PI*radius/step));
    for(let i=0;i<n;i++){
     let angle=2*Math.PI*i/n+Math.PI/2, q=L.point(a.x+Math.cos(angle)*radius,a.y+Math.sin(angle)*radius);
     if(fits(q,constrain)){p=q;found=true;break}
    }
   }
   if(!found){for(let radius=step;radius<700&&!found;radius+=step){for(let i=0;i<32;i++){let angle=2*Math.PI*i/32,q=L.point(a.x+Math.cos(angle)*radius,a.y+Math.sin(angle)*radius);if(fits(q,false)){p=q;found=true;break}}}}
  }
  used.push(p);
  const displaced=p.distanceTo(a)>2,ll=displaced?map.containerPointToLatLng(p):L.latLng(v.lat,v.lng);
  if(displaced){L.polyline([[v.lat,v.lng],ll],{pane:"pinLeaders",color:light?"#6b5041":"#aea8a5",weight:1.15,opacity:light?.60:.48,interactive:false}).addTo(leaderGroup);L.circleMarker([v.lat,v.lng],{pane:"pinLeaders",radius:2.1,stroke:false,fillColor:light?"#875742":"#c7c0b9",fillOpacity:.85,interactive:false}).addTo(leaderGroup)}
  mark.setLatLng(ll);mark.setIcon(iconFor(v,[w,h]));
 }
}
function openVenues(){closeDetailPanel();$("venues-drawer").hidden=false;$("toggle-venues").setAttribute("aria-expanded","true");$("close-venues").focus({preventScroll:true})}
function closeVenues(){$("venues-drawer").hidden=true;$("toggle-venues").setAttribute("aria-expanded","false")}
function closeDetailPanel(){let prev=selected;selected=null;currentGig=null;clearDetail();if(map&&prev&&markers.has(prev)){let row=filtered.find(x=>x.id===prev);if(row)markers.get(prev).setIcon(iconFor(row))}renderList()}
function keepPinVisible(mk){if(!map||!mk||$("detail-panel").hidden)return;let panel=$("detail-panel").getBoundingClientRect(),mobile=window.matchMedia("(max-width:620px)").matches;map.panInside(mk.getLatLng(),{paddingTopLeft:[42,Math.min(dockHeight()+45,map.getSize().y/2)],paddingBottomRight:mobile?[40,Math.min(panel.height+30,map.getSize().y*.5)]:[panel.width+45,45],animate:true})}

function iconFor(v,size=pinSize()){let c=v.precision==="uncertain"||v.gigs.every(g=>g.pending)?"check":(v.precision==="venue"?"":"approximate"),[w,h]=size;return L.divIcon({className:"custom-pin",html:'<div class="pin-wrap '+c+(selected===v.id?" selected":"")+'" style="width:'+w+'px;height:'+h+'px"><img src="pushpin.webp" alt="" draggable="false"></div>',iconSize:[w,h],iconAnchor:[w/2,h-1],popupAnchor:[0,-h]})}
function initMap(){if(!window.L){$("map-fallback").hidden=false;return}
map=L.map("map",{scrollWheelZoom:true,zoomSnap:.1,zoomDelta:.5,maxZoom:19,minZoom:5}).setView([51.2,13.7],8);map.on("click",()=>{if(!$("detail-panel").hidden)closeDetailPanel();if(!$("venues-drawer").hidden)closeVenues()});
const tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'}).addTo(map);
let failed=0;tiles.on("tileerror",()=>{failed++;if(failed===8)map.attributionControl.addAttribution("Kartenkacheln ggf. vorübergehend nicht verfügbar")});
group=L.layerGroup().addTo(map);map.createPane("pinLeaders");map.getPane("pinLeaders").style.zIndex="450";map.getPane("pinLeaders").style.pointerEvents="none";leaderGroup=L.layerGroup().addTo(map);map.on("zoomend moveend resize",schedulePins);
window.addEventListener("resize",()=>{map.invalidateSize();schedulePins()});}
function getFiltered(){let q=normalize($("search").value.trim()),year=$("year").value,allow=$("pending").checked;
return all.map(v=>({...v,gigs:v.gigs.filter(g=>(allow||!g.pending)&&(!year||((g.date||g.month||"").startsWith(year))))})).filter(v=>v.gigs.length&&(!q||normalize([v.name,v.town,v.address,v.type,...v.gigs.map(g=>g.note||"")].join(" ")).includes(q))).sort((a,b)=>b.gigs.length-a.gigs.length||a.name.localeCompare(b.name,"de"))}
function refresh(doFit=true){
filtered=getFiltered();syncTimeline();let gigs=filtered.flatMap(v=>v.gigs);let activeGigs=gigs.filter(g=>!g.pending);$("gig-count").textContent=activeGigs.length;$("venue-count").textContent=filtered.filter(v=>v.gigs.some(g=>!g.pending)).length;let ys=[...new Set(activeGigs.filter(g=>g.date||g.month).map(g=>(g.date||g.month).slice(0,4)))].sort();$("year-range").textContent=ys.length===0?"–":ys.length===1?ys[0]:ys[0]+"–"+ys.at(-1);$("results").textContent=filtered.length+" Orte";
if(!filtered.some(v=>v.id===selected)){selected=null;currentGig=null;clearDetail()}
if(map){group.clearLayers();leaderGroup.clearLayers();markers.clear();for(const v of filtered){const mark=L.marker([v.lat,v.lng],{icon:iconFor(v),title:v.name,alt:v.name,riseOnHover:true});mark.bindTooltip(escape(v.name),{direction:"top",offset:[0,-40]});mark.on("click",()=>choose(v.id,false,true));markers.set(v.id,mark);group.addLayer(mark)}if(doFit)fitMap();arrangePins()}
renderList();if(selected)renderDetail(filtered.find(v=>v.id===selected),gigKey(currentGig));
}
function renderList(){let list=$("venue-list");list.replaceChildren();if(!filtered.length){let p=document.createElement("p");p.className="no-results";p.textContent="Keine passenden Spielorte.";list.append(p);return}
for(let v of filtered){const b=document.createElement("button");b.className="venue";b.type="button";b.setAttribute("aria-pressed",String(v.id===selected));b.innerHTML='<span class="vinfo"><strong>'+escape(v.name)+'</strong><small>'+escape(v.town)+(v.precision==="uncertain"?" · prüfen":"")+'</small></span><span class="count">'+v.gigs.length+'</span>';b.addEventListener("click",()=>choose(v.id,true,true));list.append(b)}}
function choose(id,pan){let v=filtered.find(x=>x.id===id);if(!v)return;let prev=selected;selected=id;currentGig=null;closeVenues();$("detail-panel").hidden=false;$("detail-panel").scrollTop=0;renderDetail(v);renderList();if(map){for(let key of [prev,id]){if(markers.has(key)){let row=filtered.find(x=>x.id===key);markers.get(key).setIcon(iconFor(row))}}let mk=markers.get(id);if(pan){map.setView([v.lat,v.lng],Math.max(map.getZoom(),13),{animate:false});arrangePins();keepPinVisible(mk)}else{keepPinVisible(mk)}}}
function clearDetail(){renderVersion++;if(localUrl){URL.revokeObjectURL(localUrl);localUrl=null}$("detail").replaceChildren();$("detail-panel").hidden=true}
function renderDetail(v,preferred){if(!v)return;let g=v.gigs.find(g=>gigKey(g)===preferred)||v.gigs[0];currentGig=g;let n=v.gigs.filter(g=>!g.pending).length;$("detail").innerHTML='<span class="type">'+escape(v.type)+'</span><h2 class="detail-title">'+escape(v.name)+'</h2><div class="detail-place">'+escape(v.town)+(v.address?'<br>'+escape(v.address):"")+'</div><p class="detail-source">'+escape(precisionText(v))+'</p>'+(v.archiveNote?'<p class="archive-note">'+escape(v.archiveNote)+'</p>':"")+'<a class="map-link" href="https://www.openstreetmap.org/?mlat='+v.lat+'&amp;mlon='+v.lng+'#map=17/'+v.lat+'/'+v.lng+'" target="_blank" rel="noopener">Auf OpenStreetMap ansehen ↗</a><section class="gig-section"><h3>'+countText(n)+(v.gigs.some(g=>g.pending)?" · zu prüfen":"")+'</h3><label for="gig-select" class="gig-meta">Datum auswählen</label><select class="gig-select" id="gig-select"></select><div id="gig-content"></div>'+(v.gigs.length>1?'<details><summary>Alle Termine ('+v.gigs.length+')</summary><ul class="date-list" id="date-list"></ul></details>':"")+'</section>';
let select=$("gig-select");for(let x of v.gigs){let opt=document.createElement("option");opt.value=gigKey(x);opt.textContent=gigLabel(x)+(x.pending?" · prüfen":"");select.append(opt)}select.value=gigKey(g);select.addEventListener("change",()=>{currentGig=v.gigs.find(x=>gigKey(x)===select.value);renderGig(v,currentGig)});if($("date-list"))for(let x of v.gigs){let li=document.createElement("li"),b=document.createElement("button");b.type="button";b.textContent=gigLabel(x)+(x.note?" · "+x.note:"");b.addEventListener("click",()=>{select.value=gigKey(x);currentGig=x;renderGig(v,x)});li.append(b);$("date-list").append(li)}renderGig(v,g)}
function getDB(){if(!("indexedDB" in window))return Promise.reject(Error("Kein Browser-Speicher"));if(!dbPromise)dbPromise=new Promise((res,rej)=>{let r=indexedDB.open("rockin-chair-gig-photos-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("photos");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});return dbPromise}
async function dbOp(mode,key,blob){let db=await getDB();return new Promise((res,rej)=>{let t=db.transaction("photos",mode),s=t.objectStore("photos");let r=mode==="readonly"?s.get(key):blob?s.put(blob,key):s.delete(key);t.oncomplete=()=>res(r.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}
function fileName(v,g){return (g.slot||v.id+"-"+g.date)+".jpg"}
function jpeg(file){return new Promise((res,rej)=>{if(!file.type.startsWith("image/")){rej(Error("Bitte eine Bilddatei auswählen."));return}if(file.size>35*1024*1024){rej(Error("Bitte ein Bild unter 35 MB wählen."));return}let url=URL.createObjectURL(file),img=new Image();img.onload=()=>{try{let scale=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight));let c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));let ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);c.toBlob(blob=>blob?res(blob):rej(Error("Bild konnte nicht verarbeitet werden.")),"image/jpeg",.88)}catch(e){rej(e)}finally{URL.revokeObjectURL(url)}};img.onerror=()=>{URL.revokeObjectURL(url);rej(Error("Bildformat nicht unterstützt. Bitte JPG, PNG oder WebP wählen."))};img.src=url})}
function renderGig(v,g){let version=++renderVersion,key=fileName(v,g),blob=null;let content=$("gig-content");if(localUrl){URL.revokeObjectURL(localUrl);localUrl=null}
content.innerHTML='<div class="gig-media"><img id="gig-photo" class="photo" hidden alt="'+escape("Konzertfoto: "+v.name+", "+gigDateText(g))+'"><div id="photo-empty" class="photo-empty"><span class="photo-outline" aria-hidden="true"></span><span>Noch kein Konzertfoto</span></div></div><label class="photo-label">+ Foto hinzufügen<input id="photo-file" type="file" accept="image/*" aria-label="Konzertfoto aus eigenen Bildern wählen"></label><p class="photo-status" id="photo-status" role="status">Ein eigenes Bild auswählen und zunächst lokal speichern.</p><div id="photo-actions" class="photo-actions" hidden><button type="button" id="download-photo">JPG herunterladen</button><a id="upload-link" href="https://github.com/andemilligan-oss/rockin-chair-website/upload/main/photos" target="_blank" rel="noopener">Auf GitHub hochladen ↗</a><button type="button" id="remove-photo">Lokalen Entwurf entfernen</button></div>'+'<p class="gig-note">'+escape(g.note||"Live-Musik mit Rockin’ Chair")+'</p><p class="gig-meta">'+gigDateText(g)+(g.time?" · "+escape(g.time)+" Uhr":"")+'<br>'+escape(g.source)+'</p>'+(g.slot?'<section class="date-edit"><label for="manual-date">Auftrittsdatum ergänzen / ändern</label><input id="manual-date" type="date" min="2018-01-01" max="'+today+'" value="'+escape(g.date)+'"><div class="date-actions"><button id="save-date" type="button">Datum speichern</button>'+(draftDates[g.slot]?'<button id="reset-date" type="button">Entwurf zurücksetzen</button>':"")+'</div><p id="date-status" role="status">'+(draftDates[g.slot]?(storageWorks?"Datum lokal gespeichert.":"Datum nur für diese Sitzung gespeichert – bitte herunterladen."):"Datum fehlt oder ist bereits veröffentlicht.")+'</p><details'+(draftDates[g.slot]?" open":"")+'><summary>Datum öffentlich speichern</summary><p>Die Eingabe wird zunächst nur in diesem Browser gespeichert. Lade die Datumsdatei herunter und ersetze sie im Hauptordner deines GitHub-Repositorys. Nur veröffentlichte Daten erscheinen für alle.</p><div class="date-actions"><button id="export-dates" type="button"'+(!datesLoaded?' disabled title="Öffentliche Datumsdatei konnte nicht geladen werden"':"")+'>Datumsdatei herunterladen</button><a href="https://github.com/andemilligan-oss/rockin-chair-website/upload/main" target="_blank" rel="noopener">Auf GitHub hochladen ↗</a></div></details></section>':"")+'<details><summary>Foto öffentlich veröffentlichen</summary><p>Wähle ein Bild, lade es als <code>'+escape(key)+'</code> herunter und lade es mit deinem GitHub-Konto in den Ordner <code>photos/</code> hoch. Nach dem GitHub-Pages-Update erscheint es für alle Besucher. Nur veröffentlichen, wenn du die nötigen Bildrechte hast.</p><p>Bis dahin ist dein Foto ausschließlich in diesem Browser sichtbar.</p></details>';
if(g.slot){$("save-date").addEventListener("click",()=>{const d=$("manual-date").value;if(!validDate(d)){$("date-status").textContent="Bitte ein gültiges vergangenes Datum wählen.";return}saveDate(g.slot,d)});$("reset-date")?.addEventListener("click",()=>saveDate(g.slot,""));$("export-dates").addEventListener("click",exportDates)}
let photo=$("gig-photo"),empty=$("photo-empty"),status=$("photo-status"),actions=$("photo-actions"),file=$("photo-file");let show=src=>{photo.onload=()=>{if(version!==renderVersion)return;photo.hidden=false;empty.hidden=true};photo.onerror=()=>{if(version!==renderVersion)return;photo.hidden=true;empty.hidden=false};photo.src=src};
let showLocal=b=>{blob=b;if(localUrl)URL.revokeObjectURL(localUrl);localUrl=URL.createObjectURL(b);show(localUrl);actions.hidden=false;status.textContent="Lokal gespeichert. Für alle Besucher erst nach dem GitHub-Upload sichtbar."};
const loadPublic=()=>show("photos/"+encodeURIComponent(key));
loadPublic();
dbOp("readonly",key).then(b=>{if(version===renderVersion&&b&&!blob)showLocal(b)}).catch(()=>{});
file.addEventListener("change",async()=>{let picked=file.files?.[0];if(!picked)return;status.textContent="Bild wird vorbereitet…";file.disabled=true;try{let b=await jpeg(picked);if(version!==renderVersion)return;try{await dbOp("readwrite",key,b);if(version===renderVersion)showLocal(b)}catch(e){if(version===renderVersion){showLocal(b);status.textContent="Vorschau bereit, aber lokales Speichern nicht möglich. Jetzt herunterladen, damit das Bild erhalten bleibt."}}}catch(e){if(version===renderVersion)status.textContent=e.message||"Das Bild konnte nicht geladen werden."}finally{file.disabled=false;file.value=""}});
$("download-photo").addEventListener("click",()=>{if(!blob)return;let u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=key;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
$("remove-photo").addEventListener("click",async()=>{try{await dbOp("readwrite",key,null)}catch{}if(version!==renderVersion)return;blob=null;if(localUrl){URL.revokeObjectURL(localUrl);localUrl=null}actions.hidden=true;status.textContent="Lokaler Entwurf entfernt.";loadPublic()});
}
$("search").addEventListener("input",()=>refresh(true));$("year").addEventListener("change",()=>refresh(true));$("pending").addEventListener("change",()=>refresh(true));$("fit").addEventListener("click",()=>{closeDetailPanel();closeVenues();$("search").value="";$("year").value="";$("pending").checked=false;refresh(true)});
$("region").addEventListener("click",fitRegion);
$("map-theme").addEventListener("click",()=>{const light=$("atlas").classList.toggle("light-map"),b=$("map-theme");b.textContent=light?"Dunkle Karte":"Helle Karte";b.title=light?"Dunkle Karte anzeigen":"Helle Karte anzeigen";b.setAttribute("aria-pressed",String(light));schedulePins()});
$("toggle-venues").addEventListener("click",()=>{$("venues-drawer").hidden?openVenues():closeVenues()});
$("close-venues").addEventListener("click",()=>{closeVenues();$("toggle-venues").focus()});
$("close-detail").addEventListener("click",closeDetailPanel);
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(!$("detail-panel").hidden)closeDetailPanel();else if(!$("venues-drawer").hidden){closeVenues();$("toggle-venues").focus()}}});
try{initMap()}catch(e){console.error(e);map=null;$("map-fallback").hidden=false}
refresh(true);
if(!map)openVenues();
})();