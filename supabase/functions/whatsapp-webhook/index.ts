import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const response = (body:string,status:number) => new Response(body,{status});
Deno.serve(async req => {
  const verify = Deno.env.get('WA_VERIFY_TOKEN');
  const secret = Deno.env.get('WA_APP_SECRET');
  const allowedPhone = Deno.env.get('WA_ALLOWED_PHONE_NUMBER_ID');
  if (!verify || !secret || !allowedPhone) return response('Configuration missing',503);
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams;
    return q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === verify
      ? response(q.get('hub.challenge') || '',200) : response('Forbidden',403);
  }
  if (req.method !== 'POST') return response('Method not allowed',405);
  const sig = req.headers.get('x-hub-signature-256') || '';
  if (!/^sha256=[a-f0-9]{64}$/i.test(sig)) return response('Forbidden',403);
  const rawBody = new Uint8Array(await req.arrayBuffer());
  if (rawBody.byteLength > 1024*1024) return response('Too large',413);
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const signature = new Uint8Array(sig.slice(7).match(/.{2}/g)!.map(x=>parseInt(x,16)));
  if (!(await crypto.subtle.verify('HMAC',key,signature,rawBody))) return response('Forbidden',403);
  let payload;
  try { payload=JSON.parse(new TextDecoder().decode(rawBody)); } catch { return response('Invalid JSON',400); }
  for (const entry of payload.entry || []) for (const change of entry.changes || []) {
    const value = change.value;
    if (String(value?.metadata?.phone_number_id || '') !== allowedPhone) continue;
    for (const m of value.messages || []) {
      if (!m.id || !/^\d{10,15}$/.test(String(m.from)) || !/^\d{10}$/.test(String(m.timestamp))) continue;
      if (m.type !== 'text' && m.type !== 'document') continue;
      const {error} = await supabase.from('wa_messages').upsert({
        wa_message_id:m.id,direction:'in',phone:m.from,body:m.text?.body ?? m.document?.caption ?? null,
        raw:{timestamp:String(m.timestamp),type:m.type,document:m.document ? {filename:m.document.filename,caption:m.document.caption,id:m.document.id} : undefined}
      },{onConflict:'wa_message_id'});
      if (error) return response('Storage error',502);
    }
  }
  return response('ok',200);
});
