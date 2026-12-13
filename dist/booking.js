const catalogue = stock.map(([name,price,key],i)=>({
  name:name+' Garland', price, image:photos[key], festival:i===3
})).concat(names.map((name,i)=>({
  name:name+' · LG'+(201+i), image:galleryPics[i], festival:i>=8
})));
const moneyINR = n => '₹'+n.toLocaleString('en-IN');
const featured = [1,0,2,3,5,7,8,10];
let selectedProduct, quantity, cart = [];
try { cart = JSON.parse(sessionStorage.getItem('lavish-cart') || '[]'); } catch {}
for(let hour=6;hour<=22;hour+=2){
  const t=String(hour).padStart(2,'0')+':00';
  orderTime.add(new Option(t+' – '+(hour+2)+':00',t));
}
function show(n){
  if(n<0) openProduct(-n-1);
  else openProduct(16+n);
}
function openProduct(id){
  const n=id-16;
  selectedProduct=catalogue[id] || {name:nameOf(n)+' · LG'+(101+n),festival:false};
  const item=selectedProduct;
  const first=!modal.open;
  if(first){
    booking.reset();
    orderPin.value=pin.value;
    orderMode.value=mode.value;
    orderDate.value=arrival.value;
    orderTime.querySelectorAll("[data-custom]").forEach(option=>option.remove());
    if(arrivalTime.value){
      const t=arrivalTime.value;
      const customTime=new Option(t,t,false,true);
      customTime.dataset.custom="true";
      orderTime.add(customTime);
    }
  }
  day.min=indiaToday();
  scheduleFields(orderMode,orderDate,orderTime);
  titleBox.textContent=item.name;
  kind.textContent=item.festival?'Festival flowers':'Wedding collection';
  description.textContent=item.price ? [
    'Red roses with lotus accents for the garland exchange.',
    'Soft pink roses and fine gypsy flowers for a delicate wedding palette.',
    'Red flowers with gold accents for a traditional ceremony.',
    'Chamanti flowers for daily worship and festive occasions.'
  ][id] : 'A design reference for a custom arrangement. Request a quote for your preferred colours, flowers and length.';
  info.textContent=item.price ? moneyINR(item.price)+' per piece' : 'Custom design · Price on request';
  preview.classList.remove('zoom');
  magnify.hidden=!item.image;
  save.hidden=!!item.image;
  if(item.image){
    const img=new Image();
    img.src=item.image;
    img.alt=item.name;
    preview.replaceChildren(img);
    magnify.textContent='Zoom image';
    img.onclick=magnify.onclick=()=>{
      magnify.textContent=preview.classList.toggle('zoom')?'Show full image':'Zoom image';
    };
  }else{
    preview.innerHTML='<canvas tabindex="0" aria-label="Drag or use arrow keys to rotate" width="400" height="400"></canvas>';
let c=preview.firstChild,a=.18,x;draw(c,n,a);c.onpointerdown=e=>{x=e.clientX;c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(c.hasPointerCapture(e.pointerId)){a+=(e.clientX-x)*.016;x=e.clientX;draw(c,n,a)}};c.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key))draw(c,n,a+=e.key=='ArrowLeft'?-.25:.25)};
    const label=()=>save.textContent=saved.includes(n)?'♥ Saved':'♡ Save';
    label();
    save.onclick=()=>{
      saved=saved.includes(n)?saved.filter(v=>v!==n):[...saved,n];
      try {localStorage.lavish=JSON.stringify(saved)} catch {}
      label();
      paint();
    };
  }
  quantity=item.festival?1:2;
  updatePrice();
  feedback.textContent='';
  checkResult.replaceChildren();
  const suggestions=catalogue.map((_,i)=>i).filter(i=>i!==id && catalogue[i].festival===item.festival);
  const relatedIds=[...suggestions.filter(i=>i>=4),...suggestions.filter(i=>i<4)].slice(0,4);
  renderCards(related,relatedIds);
  renderCards(picks,featured.filter(i=>i!==id&&!relatedIds.includes(i)).slice(0,4));
  if(first)modal.showModal();
  modal.scrollTop=0;
  closeBtn.focus({preventScroll:true});
}
function renderCards(container,ids){
  container.replaceChildren();
  for(const id of ids){
    const item=catalogue[id];
    const button=document.createElement('button');
    button.className='card';
    const image=new Image();
    image.src=item.image;
    image.alt=item.name;
    const heading=document.createElement('h3');
    heading.textContent=item.name;
    button.append(image,heading,item.price?moneyINR(item.price)+' / piece':'Request price');
    button.onclick=()=>openProduct(id);
    container.append(button);
  }
}
function updatePrice(){
  units.textContent=quantity;
  minus.disabled=quantity===1;
  plus.disabled=quantity===99;
  subtotal.textContent=selectedProduct.price?'Subtotal '+moneyINR(quantity*selectedProduct.price):'Price on request';
}
minus.onclick=()=>{quantity--;updatePrice()};
plus.onclick=()=>{quantity++;updatePrice()};
orderMode.onchange=()=>scheduleFields(orderMode,orderDate,orderTime);
orderPin.oninput=()=>checkResult.replaceChildren();
checkPin.onclick=()=>{
  if(!orderPin.reportValidity())return;
  const link=document.createElement('a');
  link.textContent='Ask on WhatsApp';
  link.target='_blank';
  link.rel='noopener';
  link.href=whatsapp('Hi, I want to check delivery for '+selectedProduct.name+' (PIN code '+orderPin.value+').');
  checkResult.replaceChildren('The florist confirms delivery for '+orderPin.value+'. ',link);
};
function bookingLine(){
  if(!booking.reportValidity())return;
  const slot=preferredSlot(orderMode,orderDate,orderTime);
  if(!slot)return;
  if(day.value && orderMode.value==='Scheduled' && orderDate.value>day.value){
    feedback.textContent='Choose delivery on or before your event date.';
    return;
  }
  const extras=Array.from(booking.querySelectorAll('input:checked'),input=>input.value);
  const text=[selectedProduct.name,quantity+' piece(s)','PIN '+orderPin.value,slot,
    day.value && 'Event '+day.value, extras.length && 'Extras: '+extras.join(', '),note.value.trim()].filter(Boolean).join(' · ');
  return {text,total:selectedProduct.price?selectedProduct.price*quantity:null};
}
function enquiry(items){
  return whatsapp('Hello Lavish Garlands, please confirm availability, pricing and delivery for:\n'+items.map(row=>row.text).join('\n'));
}
ask.onclick=()=>{
  const row=bookingLine();
  if(row)window.open(enquiry([row]),'_blank','noopener');
};
booking.onsubmit=event=>{
  event.preventDefault();
  const row=bookingLine();
  if(!row)return;
  cart.push(row);
  refreshCart();
  bag.showModal();
};
function refreshCart(){
  try {sessionStorage.setItem('lavish-cart',JSON.stringify(cart))} catch {}
  document.querySelectorAll('.basket').forEach(b=>b.textContent='Cart ('+cart.length+')');
  lines.replaceChildren();
  cart.forEach((line,index)=>{
    const article=document.createElement('article');
    article.textContent=line.text+' · '+(line.total?moneyINR(line.total):'Quote required');
    const remove=document.createElement('button');
    remove.textContent='Remove';
    remove.onclick=()=>{cart.splice(index,1);refreshCart()};
    article.append(remove);
    lines.append(article);
  });
  amount.textContent=cart.length?'Priced items '+moneyINR(cart.reduce((sum,row)=>sum+(row.total||0),0))+'. Custom pieces, extras, delivery and slots require florist confirmation.':'Your cart is empty.';
  checkout.hidden=!cart.length;
  checkout.href=enquiry(cart);
}
document.querySelectorAll('.basket').forEach(b=>b.onclick=()=>bag.showModal());
dismiss.onclick=()=>bag.close();
refreshCart();


function updateBouquetIdeas(){
  const collections = [[5,8,10,11],[0,1,2,6],[12,13,14,15]];
  renderCards(bouquetIdeas,collections[flowerKind.selectedIndex]);
}
flowerKind.addEventListener('change',updateBouquetIdeas);
updateBouquetIdeas();
