const socket = io();

const loginScreen = document.getElementById('login-screen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const userEmailSpan = document.getElementById('user-email');
const tickersDiv = document.getElementById('tickers');
const subsGrid = document.getElementById('subs-grid');

let supported = [];
const subscriptions = new Map(); // ticker -> {el, prices: []}

loginForm.addEventListener('submit', e => {
  e.preventDefault();
  const email = emailInput.value.trim();
  socket.emit('login', { email });
});

socket.on('login_success', ({ email, supported: s }) => {
  supported = s;
  userEmailSpan.textContent = email;
  renderTickerPills();
  loginScreen.classList.add('hidden');
  dashboard.classList.remove('hidden');
});

function renderTickerPills() {
  tickersDiv.innerHTML = '';
  supported.forEach(t => {
    const btn = document.createElement('div');
    btn.className = 'ticker';
    btn.textContent = t;
    btn.onclick = () => toggleSubscription(t, btn);
    tickersDiv.appendChild(btn);
  });
}

function toggleSubscription(ticker, pillEl) {
  if (subscriptions.has(ticker)) {
    // unsubscribe
    socket.emit('unsubscribe', { ticker });
    removeSubscriptionUI(ticker);
    pillEl.classList.remove('subscribed');
  } else {
    socket.emit('subscribe', { ticker });
    addSubscriptionUI(ticker);
    pillEl.classList.add('subscribed');
  }
}

function addSubscriptionUI(ticker) {
  if (subscriptions.has(ticker)) return;
  const card = document.createElement('div');
  card.className = 'card stock';
  card.id = `sub-${ticker}`;

  const head = document.createElement('div');
  head.className = 'stock-head';
  head.innerHTML = `<div class="ticker-name">${ticker}</div><div class="price">—</div>`;

  const canvas = document.createElement('canvas');
  canvas.className = 'mini-chart';

  const footer = document.createElement('div');
  footer.style.display = 'flex';
  footer.style.justifyContent = 'space-between';
  footer.style.alignItems = 'center';
  const unsubBtn = document.createElement('button');
  unsubBtn.className = 'unsub';
  unsubBtn.textContent = 'Unsubscribe';
  unsubBtn.onclick = () => {
    // find pill and toggle
    const pills = Array.from(document.querySelectorAll('.ticker'));
    const pill = pills.find(p => p.textContent === ticker);
    if (pill) pill.classList.remove('subscribed');
    socket.emit('unsubscribe', { ticker });
    removeSubscriptionUI(ticker);
  };
  footer.appendChild(unsubBtn);

  card.appendChild(head);
  card.appendChild(canvas);
  card.appendChild(footer);

  subsGrid.appendChild(card);

  subscriptions.set(ticker, { el: card, prices: [] });
}

function removeSubscriptionUI(ticker) {
  const s = subscriptions.get(ticker);
  if (!s) return;
  s.el.remove();
  subscriptions.delete(ticker);
}

socket.on('price_update', ({ ticker, price }) => {
  const p = parseFloat(price);
  const s = subscriptions.get(ticker);
  if (!s) return; // ignore updates for unsubscribed in this client

  // maintain price history
  s.prices.push(p);
  if (s.prices.length > 40) s.prices.shift();

  // update price text and color
  const priceEl = s.el.querySelector('.price');
  const prev = s.prices.length > 1 ? s.prices[s.prices.length - 2] : p;
  priceEl.textContent = p.toFixed(2);
  priceEl.classList.remove('change-up','change-down');
  if (p > prev) priceEl.classList.add('change-up');
  else if (p < prev) priceEl.classList.add('change-down');

  // draw sparkline
  const canvas = s.el.querySelector('canvas');
  drawSparkline(canvas, s.prices);
});

function drawSparkline(canvas, prices) {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0,0,w,h);
  if (!prices || prices.length === 0) return;

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const len = prices.length;
  ctx.beginPath();
  for (let i=0;i<len;i++){
    const x = (i/(len-1)) * w;
    const y = h - ((prices[i]-min)/range) * h;
    if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  }
  // gradient stroke
  const grad = ctx.createLinearGradient(0,0,w,0);
  grad.addColorStop(0,'#60a5fa');
  grad.addColorStop(1,'#34d399');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.stroke();
}
