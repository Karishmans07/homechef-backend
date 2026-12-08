let token = localStorage.getItem("hc_token") || "";
let user = JSON.parse(localStorage.getItem("hc_user") || "null");
let cart = [];
let activeChef = null;
const $ = id => document.getElementById(id);
const api = async (path, options={}) => {
  const headers = {"Content-Type":"application/json", ...(options.headers||{})};
  if(token) headers.Authorization = "Bearer " + token;
  const response = await fetch(path,{...options,headers});
  const data = await response.json().catch(()=>({detail:"Unexpected server response"}));
  if(!response.ok) throw new Error(data.detail || "Request failed");
  return data;
};
function toast(msg){const t=$("toast");t.textContent=msg;t.style.display="block";setTimeout(()=>t.style.display="none",2600)}
function showPage(name){
  document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));
  const target=$(name+"Page"); if(target)target.classList.remove("hidden");
  $("cartDrawer").classList.add("hidden");
  if(name==="chefs")renderChefs();
  if(name==="home")loadHome();
  if(name==="dashboard")loadDashboard();
  if(name==="orders")loadOrders();
  if(name==="register")toggleChefFields();
  window.scrollTo(0,0);
}
function refreshNav(){
  $("welcome").textContent=user?"Hi, "+user.name:"";
  $("authButton").classList.toggle("hidden",!!user);
  $("joinButton").classList.toggle("hidden",!!user);
  $("logoutButton").classList.toggle("hidden",!user);
  $("cartFab").classList.toggle("hidden",!user||user.role!=="customer"||cart.length===0);
}
async function loadHome(){
  try{
    const foods=await api("/api/foods");
    $("featuredFoods").innerHTML=foods.slice(0,6).map(foodCard).join("")||"<p>No menus yet. Be the first homechef to join!</p>";
  }catch(e){$("featuredFoods").innerHTML="<p>Unable to load menus. Please refresh.</p>"}
}
function foodCard(f){return `<article class="food-card"><img src="${safeImage(f.image)}" alt="${esc(f.name)}" onerror="this.src='https://images.unsplash.com/photo-1547592180-85f173990554?w=700'"><div class="food-info"><span class="eyebrow">${esc(f.category||"HOMEMADE")}</span><h3>${esc(f.name)}</h3><p>${esc(f.description||"Freshly prepared with care")} · By ${esc(f.chef_name||"HomeChef")}</p><div class="price-row"><span class="price">₹${Number(f.price).toFixed(0)}</span><button class="small-btn" onclick="addToCart(${f.id},${f.chef_id},'${jsq(f.name)}',${Number(f.price)})">Add +</button></div></div></article>`}
function safeImage(url){return url&&/^https?:\/\//i.test(url)?esc(url):"https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80"}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function jsq(v){return String(v).replace(/\\/g,"\\\\").replace(/'/g,"\\'")}
async function renderChefs(){
  try{const chefs=await api("/api/chefs"), q=($("chefSearch")?.value||"").toLowerCase();
    const filtered=chefs.filter(c=>(c.name+" "+c.bio+" "+c.address).toLowerCase().includes(q));
    $("chefGrid").innerHTML=filtered.map(c=>`<article class="chef-card"><div class="chef-avatar">${esc(c.name.charAt(0).toUpperCase())}</div><h3>${esc(c.name)}</h3><span class="eyebrow">HOME CHEF</span><p>${esc(c.bio||"Sharing delicious homemade food.")}</p><p>✦ ${esc(c.experience||"Home cooking")} · ${c.food_count} menu items</p><button class="btn btn-dark" onclick="openChef(${c.chef_id})">View chef & menu →</button></article>`).join("")||"<p>No home chefs found. Try another search.</p>";
  }catch(e){$("chefGrid").innerHTML="<p>Unable to load chefs.</p>"}
}
async function openChef(id){
  try{const data=await api("/api/chefs/"+id);activeChef=data.chef;
    $("chefDetail").innerHTML=`<div class="detail-hero"><span class="eyebrow">MEET YOUR HOME CHEF</span><h1>${esc(data.chef.name)}</h1><p>${esc(data.chef.bio||"Homemade food, prepared with care.")}</p><p>Qualification: ${esc(data.chef.qualification||"Not provided")} · Experience: ${esc(data.chef.experience||"Not provided")}</p><p>Location: ${esc(data.chef.address||"Contact chef for location")}</p></div><div class="detail-foods"><div class="section-heading"><h2>${esc(data.chef.name)}'s menu</h2><span>${data.foods.length} dishes</span></div><div class="food-grid">${data.foods.map(f=>foodCard({...f,chef_name:data.chef.name})).join("")||"<p>This chef has not added menu items yet.</p>"}</div></div>`;
    showPage("chefDetail");
  }catch(e){toast(e.message)}
}
function toggleChefFields(){const role=document.querySelector('input[name="role"]:checked')?.value;$("chefFields").classList.toggle("hidden",role!=="chef")}
async function register(e){
  e.preventDefault();const role=document.querySelector('input[name="role"]:checked').value;
  const body={name:$("regName").value,email:$("regEmail").value,phone:$("regPhone").value,password:$("regPassword").value,role,
    qualification:$("qualification").value,experience:$("experience").value,address:$("address").value,bio:$("bio").value};
  try{await api("/api/register",{method:"POST",body:JSON.stringify(body)});$("registerMessage").textContent="Account created. Please login to continue.";e.target.reset();showPage("login")}
  catch(err){$("registerMessage").textContent=err.message}
}
async function login(e){
  e.preventDefault();try{const data=await api("/api/login",{method:"POST",body:JSON.stringify({email:$("loginEmail").value,password:$("loginPassword").value})});
    token=data.token;user=data.user;localStorage.setItem("hc_token",token);localStorage.setItem("hc_user",JSON.stringify(user));refreshNav();toast("Welcome to HOME CHEF!");
    showPage(user.role==="chef"?"dashboard":"home");
  }catch(err){$("loginMessage").textContent=err.message}
}
async function logout(){try{await api("/api/logout",{method:"POST"})}catch(e){}token="";user=null;cart=[];localStorage.removeItem("hc_token");localStorage.removeItem("hc_user");refreshNav();showPage("home");toast("You have logged out")}
function addToCart(foodId,chefId,name,price){
  if(!user){toast("Please login before adding food to your basket.");showPage("login");return}
  if(user.role!=="customer"){toast("HomeChef accounts cannot place customer orders.");return}
  if(cart.length&&cart[0].chef_id!==chefId){toast("Please place a separate order with one chef at a time.");return}
  const item=cart.find(x=>x.food_id===foodId);if(item)item.quantity++;else cart.push({food_id:foodId,chef_id:chefId,name,price,quantity:1});
  renderCart();refreshNav();toast("Added to your basket");
}
function renderCart(){$("cartItems").innerHTML=cart.map((x,i)=>`<div class="menu-row"><span>${esc(x.name)} × ${x.quantity}<br>₹${x.price*x.quantity}</span><span><button onclick="changeQty(${i},-1)">−</button> <button onclick="changeQty(${i},1)">+</button></span></div>`).join("")||"<p>Your basket is empty.</p>";$("cartTotal").textContent="₹"+cart.reduce((s,x)=>s+x.price*x.quantity,0).toFixed(2);$("cartCount").textContent=cart.reduce((s,x)=>s+x.quantity,0)}
function changeQty(i,d){cart[i].quantity+=d;if(cart[i].quantity<=0)cart.splice(i,1);renderCart();refreshNav()}
function openCart(){$("cartDrawer").classList.remove("hidden");renderCart()}
function closeCart(){$("cartDrawer").classList.add("hidden")}
async function placeOrder(){
  if(!cart.length){$("cartMessage").textContent="Your basket is empty.";return}
  try{const result=await api("/api/orders",{method:"POST",body:JSON.stringify({chef_id:cart[0].chef_id,items:cart.map(x=>({food_id:x.food_id,quantity:x.quantity})),address:$("deliveryAddress").value})});
    cart=[];renderCart();refreshNav();$("cartMessage").textContent=`Order #${result.order_id} placed successfully!`;toast("Your order has been placed");setTimeout(()=>{closeCart();showPage("orders")},900);
  }catch(e){$("cartMessage").textContent=e.message}
}
async function loadDashboard(){
  if(!user||user.role!=="chef"){showPage("login");return}
  try{const [orders,profile]=await Promise.all([api("/api/orders"),api("/api/chef/me")]);
    const detail=await api("/api/chefs/"+profile.chef_id);
    $("myMenu").innerHTML=detail.foods.map(f=>`<div class="menu-row"><span>${esc(f.name)} · ₹${f.price}</span><button onclick="removeFood(${f.id})">Remove</button></div>`).join("")||"<p>No menu items added yet.</p>";
    renderOrderCards(orders,true);
  }catch(e){toast(e.message)}
}
async function addFood(e){e.preventDefault();try{await api("/api/foods",{method:"POST",body:JSON.stringify({name:$("foodName").value,description:$("foodDescription").value,category:$("foodCategory").value,price:Number($("foodPrice").value),image:$("foodImage").value})});$("foodMessage").textContent="Menu item added successfully.";e.target.reset();loadDashboard()}catch(err){$("foodMessage").textContent=err.message}}
async function removeFood(id){if(!confirm("Remove this dish from your menu?"))return;try{await api("/api/foods/"+id,{method:"DELETE"});loadDashboard();toast("Menu item removed")}catch(e){toast(e.message)}}
function renderOrderCards(orders,isChef){$("chefOrders").innerHTML=orders.map(o=>`<div class="order-card"><strong>Order #${o.id} · ₹${Number(o.total).toFixed(2)}</strong><p>${isChef?"Customer: "+esc(o.customer_name):"Chef: "+esc(o.chef_name)} · ${esc(o.status)}</p><p>${o.items.map(i=>esc(i.name)+" × "+i.quantity).join(", ")}</p><p>${esc(o.address)}</p>${isChef?`<select id="status${o.id}"><option>${esc(o.status)}</option>${["Accepted","Preparing","Ready","Completed","Cancelled"].filter(s=>s!==o.status).map(s=>`<option>${s}</option>`).join("")}</select> <button class="small-btn" onclick="updateStatus(${o.id})">Update status</button>`:""}</div>`).join("")||"<p>No orders yet.</p>"}
async function updateStatus(id){try{await api("/api/orders/"+id,{method:"PATCH",body:JSON.stringify({status:$("status"+id).value})});toast("Order status updated");loadDashboard()}catch(e){toast(e.message)}}
async function loadOrders(){if(!user){$("orderHistory").innerHTML="<p>Please login to view your orders.</p>";return}try{const orders=await api("/api/orders");$("orderHistory").innerHTML=orders.map(o=>`<div class="order-card"><strong>Order #${o.id} · ₹${Number(o.total).toFixed(2)}</strong><p>${user.role==="chef"?"Customer: "+esc(o.customer_name):"HomeChef: "+esc(o.chef_name)}</p><p>${o.items.map(i=>esc(i.name)+" × "+i.quantity).join(", ")}</p><p>Status: ${esc(o.status)} · ${esc(o.created_at)}</p></div>`).join("")||"<p>No orders found.</p>"}catch(e){$("orderHistory").innerHTML="<p>"+esc(e.message)+"</p>"}}
async function boot(){refreshNav();try{if(token){const me=await api("/api/me");user={id:me.id,name:me.name,role:me.role};localStorage.setItem("hc_user",JSON.stringify(user))}}catch(e){token="";user=null;localStorage.removeItem("hc_token");localStorage.removeItem("hc_user")}refreshNav();loadHome()}
boot();
