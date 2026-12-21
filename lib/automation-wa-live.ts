import { createClient } from '@supabase/supabase-js';

export async function fetchLiveWhatsAppItems(whitelist: string[]) {
  if (process.env.AVENQUIS_WA_LIVE_ENABLED !== '1') return [];
  if (process.env.AVENQUIS_WA_SIGNED_WEBHOOK_CONFIRMED !== '1') {
    throw new Error('Signed webhook deployment not confirmed');
  }
  const since = Date.parse(process.env.AVENQUIS_WA_SINCE_ISO || '');
  if (!Number.isFinite(since) || since > Date.now() || Date.now() - since > 7*86400000) {
    throw new Error('Choose a valid live collection start time within 7 days');
  }
  const phones = Array.from(new Set(whitelist.filter(x => /^\+?8801\d{9}$/.test(x)).map(x => x.replace(/\D/g,''))));
  if (!phones.length) return [];
  const url = process.env.SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) || !key) {
    throw new Error('Server-only Supabase connection missing');
  }
  const sb = createClient(url, key, {auth:{persistSession:false,autoRefreshToken:false}});
  const accepted = new Set(phones);
  const out: { id:string; sender:string; text:string; attachmentName?:string }[] = [];
  for (let page = 0; page < 5; page++) {
    const {data,error} = await sb.from('wa_messages')
      .select('wa_message_id,phone,body,raw')
      .eq('direction','in')
      .in('phone', phones.flatMap(x => [x,'+'+x]))
      .gte('raw->>timestamp', String(Math.floor(since/1000)))
      .order('wa_message_id', {ascending:true})
      .range(page*100,page*100+99);
    if (error) throw new Error('WhatsApp inbound store query failed; check schema and access');
    for (const row of data || []) {
      const phone = String(row.phone || '').replace(/\D/g,'');
      const raw = row.raw as {timestamp?:string; document?:{filename?:string;caption?:string}} | null;
      if (!accepted.has(phone) || !raw?.timestamp || Number(raw.timestamp)*1000 < since) continue;
      const name = raw.document?.filename;
      const message = String(row.body || raw.document?.caption || name || '').trim();
      if (row.wa_message_id && message) out.push({id:String(row.wa_message_id),sender:'+'+phone,text:message.slice(0,5000),attachmentName:name});
    }
    if (!data || data.length < 100) break;
  }
  return out;
}
