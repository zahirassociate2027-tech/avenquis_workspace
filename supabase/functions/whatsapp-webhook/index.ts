import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // Meta webhook verification
  if (req.method === "GET") {
    if (
      url.searchParams.get("hub.mode") === "subscribe" &&
      url.searchParams.get("hub.verify_token") === Deno.env.get("WA_VERIFY_TOKEN")
    ) {
      return new Response(url.searchParams.get("hub.challenge"), { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }

  // Incoming messages
  const payload = await req.json();
  const msgs = payload?.entry?.[0]?.changes?.[0]?.value?.messages ?? [];
  for (const m of msgs) {
    await supabase.from("wa_messages").upsert({
      wa_message_id: m.id,
      direction: "in",
      phone: m.from,
      body: m.text?.body ?? null,
      raw: m,
    }, { onConflict: "wa_message_id" });
  }
  return new Response("ok", { status: 200 });
});
