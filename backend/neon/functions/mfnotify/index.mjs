import {
  createCipheriv, createPrivateKey, createPublicKey, diffieHellman,
  hkdfSync, randomBytes, sign, verify, generateKeyPairSync,
} from 'node:crypto';
import { connect as tlsConnect } from 'node:tls';

const APP_ORIGINS = new Set((process.env.APP_ORIGINS || 'https://mrnehemiah.github.io').split(',').map(x => x.trim()).filter(Boolean));
const DATA_API_URL = process.env.DATA_API_URL;
const TABLE = 'my_finance_notification_subscriptions';
let jwksCache = { expires: 0, keys: [] };
const b64url = value => Buffer.from(value).toString('base64url');
const fromB64url = value => Buffer.from(String(value || ''), 'base64url');
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers });

function cors(request) {
  const origin = request.headers.get('origin');
  if (origin && !APP_ORIGINS.has(origin)) return null;
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Max-Age': '600',
    'Cache-Control': 'no-store',
  };
}

async function readJson(request, maxBytes = 8192) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > maxBytes) throw new Error('Request body is too large.');
  const raw = await request.text();
  if (Buffer.byteLength(raw) > maxBytes) throw new Error('Request body is too large.');
  return raw ? JSON.parse(raw) : {};
}

async function verifySession(request) {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.toLowerCase().startsWith('bearer ')) return null;
  const token = authorization.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, claims;
  try {
    header = JSON.parse(fromB64url(parts[0]).toString('utf8'));
    claims = JSON.parse(fromB64url(parts[1]).toString('utf8'));
  } catch { return null; }
  if (header.alg !== 'EdDSA' || !header.kid || !claims.sub || !claims.iss || !claims.exp) return null;
  const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
  const authBase = process.env.NEON_AUTH_BASE_URL;
  if (!jwksUrl || !authBase) throw new Error('Neon Auth verification is not configured.');
  const expectedOrigin = new URL(authBase).origin;
  const audience = claims.aud;
  if (claims.iss !== expectedOrigin || !(audience === expectedOrigin || (Array.isArray(audience) && audience.includes(expectedOrigin))) || Number(claims.exp) <= Math.floor(Date.now() / 1000)) return null;
  if (claims.nbf && Number(claims.nbf) > Math.floor(Date.now() / 1000)) return null;
  if (Date.now() > jwksCache.expires) {
    const response = await fetch(jwksUrl, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Could not load Neon Auth signing keys.');
    const body = await response.json();
    jwksCache = { keys: Array.isArray(body.keys) ? body.keys : [], expires: Date.now() + 5 * 60 * 1000 };
  }
  const jwk = jwksCache.keys.find(key => key.kid === header.kid && key.kty === 'OKP' && key.crv === 'Ed25519');
  if (!jwk) return null;
  try {
    const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
    return verify(null, Buffer.from(parts[0] + '.' + parts[1]), publicKey, fromB64url(parts[2])) ? claims : null;
  } catch { return null; }
}

async function dataRequest(resource, token, method = 'GET', body, params = {}, prefer) {
  const headers = { authorization: `Bearer ${token}`, accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (prefer) headers.prefer = prefer;
  const url = new URL(resource, DATA_API_URL.endsWith('/') ? DATA_API_URL : DATA_API_URL + '/');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error(`Notification storage request failed (${response.status}): ${detail}`);
  }
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function allowedPushEndpoint(endpoint) {
  let url;
  try { url = new URL(endpoint); } catch { return false; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return host === 'fcm.googleapis.com' ||
    host === 'updates.push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com') ||
    host === 'web.push.apple.com' || host.endsWith('.push.apple.com') ||
    host === 'wns.windows.com' || host.endsWith('.notify.windows.com');
}

function vapidKeys() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error('Web Push keys are not configured.');
  return { publicKey, privateKey };
}

function vapidToken(endpoint) {
  const { publicKey, privateKey } = vapidKeys();
  const url = new URL(endpoint);
  const rawPublic = fromB64url(publicKey);
  const x = rawPublic.subarray(1, 33), y = rawPublic.subarray(33, 65), d = fromB64url(privateKey);
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64url(x), y: b64url(y), d: b64url(d) }, format: 'jwk' });
  const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64url(JSON.stringify({
    aud: url.origin, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: process.env.VAPID_SUBJECT || 'https://mrnehemiah.github.io/',
  }));
  const unsigned = header + '.' + payload;
  return unsigned + '.' + b64url(sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }));
}

function encryptPush(subscription, payload) {
  const userPublic = fromB64url(subscription.p256dh);
  const authSecret = fromB64url(subscription.auth);
  if (userPublic.length !== 65 || userPublic[0] !== 4 || authSecret.length < 16) throw new Error('Invalid push subscription keys.');
  const receiverKey = createPublicKey({
    key: { kty: 'EC', crv: 'P-256', x: b64url(userPublic.subarray(1, 33)), y: b64url(userPublic.subarray(33, 65)) },
    format: 'jwk',
  });
  const ephemeral = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const ephemeralJwk = ephemeral.publicKey.export({ format: 'jwk' });
  const senderPublic = Buffer.concat([Buffer.from([4]), fromB64url(ephemeralJwk.x), fromB64url(ephemeralJwk.y)]);
  const sharedSecret = diffieHellman({ privateKey: ephemeral.privateKey, publicKey: receiverKey });
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), userPublic, senderPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', sharedSecret, authSecret, info, 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const plaintext = Buffer.concat([Buffer.from(JSON.stringify(payload)), Buffer.from([2])]);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4); recordSize.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, recordSize, Buffer.from([senderPublic.length]), senderPublic, encrypted]);
}

async function sendPush(subscription, payload) {
  if (!allowedPushEndpoint(subscription.endpoint)) throw new Error('Unsupported push service endpoint.');
  const body = encryptPush(subscription, payload);
  const { publicKey } = vapidKeys();
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      authorization: `vapid t=${vapidToken(subscription.endpoint)}, k=${publicKey}`,
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: '86400',
      urgency: payload.priority === 'critical' ? 'high' : 'normal',
    },
    body, signal: AbortSignal.timeout(10000),
  });
  return response.status;
}

function createSmtpChannel(socket) {
 let buffer='';const waiters=[];
 const fail=e=>{while(waiters.length)waiters.shift().reject(e)};
 const flush=()=>{while(waiters.length){const lines=buffer.split('\r\n');let end=-1;for(let i=0;i<lines.length-1;i++){if(/^\d{3} /.test(lines[i])){end=i;break}}if(end<0)return;const response=lines.slice(0,end+1).join('\r\n');buffer=lines.slice(end+1).join('\r\n');waiters.shift().resolve(response)}};
 socket.on('data',chunk=>{buffer+=chunk.toString('utf8');flush()});socket.on('error',fail);socket.on('close',()=>fail(new Error('Gmail SMTP connection closed unexpectedly.')));socket.setTimeout(15000,()=>{const e=new Error('Gmail SMTP timed out.');fail(e);socket.destroy(e)});
 return {read:()=>new Promise((resolve,reject)=>{waiters.push({resolve,reject});flush()}),write:value=>socket.write(value)};
}
const EMAIL_TEMPLATES = {
 money:{label:'Money update',eyebrow:'MONEY ACTIVITY',accent:'#d63391',intro:'A new money activity has been recorded in My Finance.'},
 budget:{label:'Budget alert',eyebrow:'BUDGET MONITOR',accent:'#8b45c8',intro:'There is an update about one of your budgets.'},
 debts:{label:'Debt & loan reminder',eyebrow:'DEBTS & LOANS',accent:'#b45309',intro:'There is an update about a debt or loan you are tracking.'},
 payments:{label:'Planned payment reminder',eyebrow:'PAYMENT PLANNING',accent:'#8b45c8',intro:'A planned payment in My Finance needs your attention.'},
 goals:{label:'Savings goal update',eyebrow:'SAVINGS GOALS',accent:'#15966b',intro:'Your savings goal has a new milestone or reminder.'},
 ai:{label:'AI financial insight',eyebrow:'AI INSIGHT',accent:'#7438c8',intro:'Your My Finance assistant has prepared a financial insight.'},
 reports:{label:'Financial report',eyebrow:'FINANCIAL REPORT',accent:'#7438c8',intro:'Your requested or scheduled financial report is ready.'},
 security:{label:'Security notice',eyebrow:'ACCOUNT SECURITY',accent:'#c2414b',intro:'There is an important security update for your account.'}
};
function emailEscape(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function buildNotificationEmail({title,text,type,priority,createdAt}){
 const key=Object.prototype.hasOwnProperty.call(EMAIL_TEMPLATES,type)?type:'money';
 const tpl=EMAIL_TEMPLATES[key],safeTitle=emailEscape(title),safeText=emailEscape(text).replace(/\r\n|\r|\n/g,'<br>');
 const date=createdAt&&Number.isFinite(Date.parse(createdAt))?new Date(createdAt).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Dar_es_Salaam'}):new Date().toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Dar_es_Salaam'});
 const priorityLabel=String(priority||'normal').toLowerCase()==='critical'?'Critical':String(priority||'normal').toLowerCase()==='high'?'Important':'Information';
 const url='https://mrnehemiah.github.io/My-finance/';
 const plain=[tpl.label,'My Finance',title,text,'Priority: '+priorityLabel,'Date: '+date,'Open My Finance: '+url,'You receive this email because email notifications are enabled in your My Finance preferences.'].join('\n\n');
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;padding:0;background:#f7f2fa;font-family:Arial,Helvetica,sans-serif;color:#30243a;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">'+safeTitle+' — My Finance notification</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f7f2fa;padding:28px 12px;"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #eee3f2;border-radius:20px;overflow:hidden;"><tr><td align="center" style="padding:27px 24px;background:linear-gradient(115deg,#e83e9b,#7438c8);color:#ffffff;"><div style="font-size:25px;font-weight:800;letter-spacing:-.7px;">My Finance</div><div style="font-size:10px;letter-spacing:2px;margin-top:7px;color:#fbeafa;">YOUR PERSONAL FINANCE ASSISTANT</div></td></tr><tr><td style="padding:30px 28px 12px;"><div style="font-size:10px;font-weight:800;letter-spacing:1.5px;color:'+tpl.accent+';">'+tpl.eyebrow+'</div><h1 style="font-size:23px;line-height:1.3;margin:10px 0 12px;color:#30243a;">'+safeTitle+'</h1><p style="font-size:14px;line-height:1.7;color:#6e6278;margin:0 0 19px;">'+tpl.intro+'</p><div style="border:1px solid #eee3f2;border-left:4px solid '+tpl.accent+';border-radius:12px;padding:17px;background:#fdfbfe;font-size:14px;line-height:1.7;color:#40344a;overflow-wrap:anywhere;">'+safeText+'</div><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:18px;"><tr><td style="padding:7px 10px;border-radius:20px;background:#f3eafa;color:#68418a;font-size:11px;font-weight:700;">'+priorityLabel+'</td><td style="padding-left:10px;color:#887d90;font-size:11px;">'+emailEscape(date)+'</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 12px;"><tr><td align="center" bgcolor="#8b45c8" style="border-radius:11px;background:linear-gradient(110deg,#e83e9b,#7438c8);"><a href="'+url+'" style="display:inline-block;padding:13px 22px;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;">Open My Finance</a></td></tr></table><p style="font-size:11px;line-height:1.6;color:#8a7e91;margin:15px 0 8px;">This message is an update from your manually maintained My Finance workspace. It does not initiate a payment or move money.</p></td></tr><tr><td align="center" style="padding:18px 24px;background:#faf6fc;border-top:1px solid #eee3f2;color:#887d90;font-size:10px;line-height:1.7;">My Finance · Personal Finance Management<br>You received this email because email notifications are enabled in your preferences.<br><a href="'+url+'" style="color:#7438c8;text-decoration:underline;">Notification preferences</a></td></tr></table></td></tr></table></body></html>';
 return {plain,html};
}
async function sendGmailSmtp({to,subject,text,type,priority,createdAt}){
 const username=String(process.env.GMAIL_USER||'').trim(),appPassword=String(process.env.GMAIL_APP_PASSWORD||'').replace(/\s+/g,''),fromHeader=String(process.env.EMAIL_FROM||'').replace(/[\r\n]/g,' ').trim();
 if(!username||!appPassword||!fromHeader)throw new Error('Gmail SMTP credentials are not configured.');
 const socket=tlsConnect({host:'smtp.gmail.com',port:465,servername:'smtp.gmail.com',rejectUnauthorized:true}),channel=createSmtpChannel(socket);
 try{
  await new Promise((resolve,reject)=>{socket.once('secureConnect',resolve);socket.once('error',reject)});
  const expect=async(command,accepted)=>{if(command)channel.write(command+'\r\n');const response=await channel.read(),code=Number(response.slice(0,3));if(!accepted.includes(code))throw new Error('Gmail SMTP rejected a command ('+code+').');return response};
  await expect(null,[220]);await expect('EHLO myfinance.local',[250]);await expect('AUTH LOGIN',[334]);await expect(Buffer.from(username).toString('base64'),[334]);await expect(Buffer.from(appPassword).toString('base64'),[235]);await expect('MAIL FROM:<'+username+'>',[250]);await expect('RCPT TO:<'+to+'>',[250,251]);await expect('DATA',[354]);
  const encodedSubject='=?UTF-8?B?'+Buffer.from(subject,'utf8').toString('base64')+'?=',email=buildNotificationEmail({title:subject,text,type,priority,createdAt}),boundary='mf_'+crypto.randomUUID().replace(/-/g,'');
  const encodePart=value=>Buffer.from(value,'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n')||'';
  const message=['From: '+fromHeader,'To: '+to,'Subject: '+encodedSubject,'MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',encodePart(email.plain),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',encodePart(email.html),'--'+boundary+'--'].join('\r\n').replace(/(^|\r\n)\./g,'$1..');
  channel.write(message+'\r\n.\r\n');const sent=await channel.read();if(Number(sent.slice(0,3))!==250)throw new Error('Gmail SMTP did not accept the message.');await expect('QUIT',[221]);return true;
 }finally{socket.end()}
}
async function handle(request) {
  const headers = cors(request);
  if (!headers) return new Response('Origin not allowed', { status: 403 });
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

  if (request.method === 'GET' && path === '/config') {
    const keys = vapidKeys();
    return json({ vapidPublicKey: keys.publicKey, pushEnabled: true, emailEnabled: !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD && process.env.EMAIL_FROM) }, 200, headers);
  }

  const claims = await verifySession(request);
  if (!claims) return json({ error: 'Unauthorized' }, 401, headers);
  const token = request.headers.get('authorization').slice(7).trim();
  const userId = String(claims.sub);

  if (request.method === 'POST' && path === '/subscribe') {
    const body = await readJson(request);
    if (!allowedPushEndpoint(body.endpoint) || !body.keys || typeof body.keys.p256dh !== 'string' || typeof body.keys.auth !== 'string') return json({ error: 'Invalid push subscription.' }, 400, headers);
    if (fromB64url(body.keys.p256dh).length !== 65 || fromB64url(body.keys.auth).length < 16) return json({ error: 'Invalid push encryption keys.' }, 400, headers);
    await dataRequest('rpc/save_my_finance_notification_subscription', token, 'POST', {
      p_endpoint: body.endpoint, p_p256dh: body.keys.p256dh, p_auth: body.keys.auth,
      p_expiration_time: Number.isFinite(body.expirationTime) ? body.expirationTime : null,
      p_user_agent: String(request.headers.get('user-agent') || '').slice(0, 512),
    });
    return json({ ok: true }, 200, headers);
  }

  if (request.method === 'DELETE' && path === '/subscribe') {
    const body = await readJson(request);
    if (!allowedPushEndpoint(body.endpoint)) return json({ error: 'Invalid push endpoint.' }, 400, headers);
    await dataRequest(TABLE, token, 'DELETE', undefined, { endpoint: `eq.${body.endpoint}` });
    return json({ ok: true }, 200, headers);
  }

  if (request.method === 'DELETE' && path === '/subscriptions') {
    await dataRequest(TABLE, token, 'DELETE', undefined, { user_id: `eq.${userId}` });
    return json({ ok: true }, 200, headers);
  }

  if (request.method === 'POST' && path === '/push') {
    const body = await readJson(request, 4096);
    const title = String(body.title || 'My Finance').slice(0, 100);
    const message = String(body.body || 'You have a new financial update.').slice(0, 280);
    const priority = ['low', 'normal', 'high', 'critical'].includes(body.priority) ? body.priority : 'normal';
    const rows = await dataRequest(TABLE, token, 'GET', undefined, { select: 'endpoint,p256dh,auth', order: 'created_at.desc' });
    const subscriptions = Array.isArray(rows) ? rows : [];
    const excluded = typeof body.excludeEndpoint === 'string' ? body.excludeEndpoint : '';
    let sent = 0, removed = 0, failed = 0;
    for (const subscription of subscriptions) {
      if (subscription.endpoint === excluded) continue;
      try {
        const status = await sendPush(subscription, {
          title, body: message, url: '/?openNotifications=1',
          tag: String(body.id || 'my-finance-update').slice(0, 100), priority,
        });
        if (status >= 200 && status < 300) sent++;
        else if (status === 404 || status === 410) {
          await dataRequest(TABLE, token, 'DELETE', undefined, { endpoint: `eq.${subscription.endpoint}` }); removed++;
        } else failed++;
      } catch { failed++; }
    }
    return json({ ok: true, sent, removed, failed }, 200, headers);
  }

  if (request.method === 'POST' && path === '/email') {
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD || !process.env.EMAIL_FROM) return json({ error: 'Gmail SMTP is not configured yet.' }, 503, headers);
    const email=typeof claims.email==='string'?claims.email:'',verified=claims.email_verified===true||claims.emailVerified===true;
    if(!verified||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'A verified account email is required.'},403,headers);
    const body=await readJson(request,4096),subject=String(body.title||'My Finance update').replace(/[\r\n]/g,' ').slice(0,120),text=String(body.body||'You have a new financial update.').slice(0,3000),type=['money','budget','debts','payments','goals','ai','reports','security'].includes(body.type)?body.type:'money',priority=['low','normal','high','critical'].includes(body.priority)?body.priority:'normal',createdAt=typeof body.createdAt==='string'?body.createdAt:null;
    const reservation=await dataRequest('rpc/reserve_my_finance_notification_email_slot',token,'POST',{}),reservationId=typeof reservation==='string'?reservation:Array.isArray(reservation)?reservation[0]:null;
    if(!reservationId)return json({error:'Email rate limit reached. Try again later.'},429,{...headers,'Retry-After':'3600'});
    try{
      await sendGmailSmtp({to:email,subject,text,type,priority,createdAt});
      await dataRequest('my_finance_notification_email_log',token,'PATCH',{status:'sent',provider_message_id:null},{id:`eq.${reservationId}`},'return=minimal');
    }catch(error){
      try{await dataRequest('my_finance_notification_email_log',token,'PATCH',{status:'failed',provider_message_id:null},{id:`eq.${reservationId}`},'return=minimal')}catch(logError){console.error('[mfnotify] Could not update email delivery log',logError?.message||logError)}
      console.error('[mfnotify] Gmail SMTP delivery failed',error?.message||error);
      return json({error:'Gmail email delivery failed. Check the sender configuration.'},502,headers);
    }
    return json({ok:true},200,headers);
  }

  return json({ error: 'Not found' }, 404, headers);
}

async function safeHandle(request) {
  const headers = cors(request);
  if (!headers) return new Response('Origin not allowed', { status: 403 });
  try { return await handle(request); }
  catch (error) {
    console.error('[mfnotify]', error?.message || error);
    return json({ error: 'Notification delivery is temporarily unavailable.' }, 500, headers);
  }
}

export default { fetch: safeHandle };
