import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';

const SKILLS_DIR = 'C:\\Users\\RAKIB\\.gemini\\config\\skills';

const SKILL_RULES: { name: string; pattern: RegExp }[] = [
  {
    name: 'fames-r-fs-analysis-and-requisition',
    pattern: /fs-rev-001|requisition|pbc|13[- ]?task|fames-r-fs-analysis|financial statement|draft fs|অডিট রিকুইজিশন|রিকুইজিশন/,
  },
  {
    name: 'fames-r-balance-confirmations',
    pattern: /balance confirmation|isa 505|bank confirmation|payable confirmation|receivable confirmation|কনফার্মেশন/,
  },
  {
    name: 'fames-r-engagement-letters',
    pattern: /engagement letter|eoi|consent|acceptance|isa 210|authorization letter|এনগেজমেন্ট/,
  },
  {
    name: 'fames-r-accounts-formatter',
    pattern: /format accounts|accounts formatter|8[- ]?sheet|century gothic/,
  },
  {
    name: 'fames-r-accounts-preparation',
    pattern: /accounts preparation|prepare draft|draft accounts/,
  },
  {
    name: 'fames-r-accounts-review',
    pattern: /accounts review|fs review|tie-out|comparative|অ্যাকাউন্টস রিভিউ/,
  },
  {
    name: 'fames-r-audit-review',
    pattern: /audit review|file review|working paper review|অডিট রিভিউ/,
  },
  {
    name: 'fames-r-format-review',
    pattern: /format review|layout review|formatting check|ফরম্যাট রিভিউ/,
  },
  {
    name: 'fames-r-audit-workflow',
    pattern: /start task 0?[1-6]|audit workflow/,
  },
  {
    name: 'fames-r-post-draft-automation',
    pattern: /auto run|post-draft|format to file closing|অটো রান/,
  },
  {
    name: 'fames-r-received-docs-and-workings',
    pattern: /document receipt|received docs|a-01|a-16|working paper|ওয়ার্কিং পেপার/,
  },
  {
    name: 'individual-tax-return',
    pattern: /tax return|income tax|client profile|ita 2023|ereturn|e-return|ট্যাক্স|রিটার্ন/,
  },
  {
    name: 'dse-market-analyst',
    pattern: /\bdse\b|dsex|ds30|dhaka stock|share market|শেয়ার/,
  },
];

function loadSkillContext(prompt: string): string {
  const lower = prompt.toLowerCase();
  const matched: string[] = ['gemini-spark-instructions'];

  for (const rule of SKILL_RULES) {
    if (rule.pattern.test(lower) && !matched.includes(rule.name)) {
      matched.push(rule.name);
    }
  }

  const sections: string[] = [];
  for (const skillName of matched) {
    try {
      const skillPath = path.join(SKILLS_DIR, skillName, 'SKILL.md');
      if (fs.existsSync(skillPath)) {
        const content = fs.readFileSync(skillPath, 'utf-8');
        sections.push(`\n--- ACTIVE SKILL: ${skillName} ---\n${content}\n--- END SKILL ---`);
      }
    } catch {
      // ignore read errors
    }
  }
  return sections.join('\n');
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface AgentHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

interface ClientDirectoryItem {
  name: string;
  organization?: string;
  email?: string;
  phone?: string;
  telegramId?: string;
}

interface AgentResponsePayload {
  reply: string;
  actionType:
    | 'none'
    | 'send_email'
    | 'send_telegram'
    | 'send_whatsapp'
    | 'open_browser'
    | 'save_client';
  to: string;
  subject: string;
  body: string;
  url: string;
  clientName: string;
  clientOrg: string;
  clientEmail: string;
  clientPhone: string;
  snippetFilename: string;
  snippetLanguage: string;
  snippetCode: string;
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY && !process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { ok: false, error: 'No AI provider API key configured.' },
        { status: 500 }
      );
    }

    const reqBody = (await req.json()) as {
      prompt?: string;
      message?: string;
      responseLanguage?: 'bn' | 'en';
      contextLabel?: string;
      approvalMode?: string;
      history?: AgentHistoryItem[];
      clients?: ClientDirectoryItem[];
      channels?: {
        gmailConnected?: boolean;
        gmailEmail?: string | null;
        telegramConfigured?: boolean;
        telegramTarget?: string;
        whatsappConfigured?: boolean;
        whatsappDefaultPhone?: string;
        desktopRuntime?: boolean;
      };
      channelHint?: 'email' | 'telegram' | 'whatsapp';
    };

    const promptSource =
      typeof reqBody.prompt === 'string' && reqBody.prompt.trim()
        ? reqBody.prompt
        : typeof reqBody.message === 'string'
        ? reqBody.message
        : '';
    const prompt = promptSource.trim();
    if (!prompt) {
      return NextResponse.json(
        { ok: false, error: 'Prompt is required.' },
        { status: 400 }
      );
    }

    const responseLanguage: 'bn' | 'en' =
      reqBody.responseLanguage === 'en' ? 'en' : 'bn';

    const historyText = Array.isArray(reqBody.history)
      ? reqBody.history
          .slice(-6)
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
          .join('\n')
      : '';

    const clientRows = Array.isArray(reqBody.clients)
      ? reqBody.clients.slice(0, 60)
      : [];
    const clientDirectoryText =
      clientRows.length > 0
        ? clientRows
            .map(
              (c, idx) =>
                `${idx + 1}. ${c.name}${c.organization ? ` (${c.organization})` : ''} | Email: ${c.email || '-'} | Phone/WhatsApp: ${c.phone || '-'}${c.telegramId ? ` | Telegram: ${c.telegramId}` : ''}`
            )
            .join('\n')
        : '(No saved clients yet)';

    const ch = reqBody.channels || {};
    const channelHintInstruction = reqBody.channelHint
      ? `The user is specifically requesting a draft for channel "${reqBody.channelHint}". Always set actionType to "send_${reqBody.channelHint}" and populate a complete, ready-to-send subject (if email) and body.`
      : '';

    const languageInstruction =
      responseLanguage === 'en'
        ? 'Default Response Language: English. Reply in clear, professional English unless the user explicitly asks for Bangla or Banglish.'
        : `Default Response Language: Bangla (বাংলা).
- ALWAYS write your conversational "reply" in natural, clear, professional Bangla (বাংলা script) by default—even if the user writes in English or Banglish—unless the user explicitly instructs you to reply in English (e.g., "reply in English", "in English", "ইংরেজিতে লেখো").
- When drafting an email, Telegram message, or WhatsApp message ("subject" and "body"), write in natural, polite Bangla by default unless the user explicitly asks for English.
- Keep technical identifiers (emails, phone numbers, URLs, JSON keys, code snippets, and official form numbers such as Mushak 9.1 or RJSC Form VI) accurate.`;

    const skillContext = loadSkillContext(prompt);

    const systemInstruction = `You are AVENQUIS CoS (Chief of Staff), an intelligent Chartered Accountancy, Tax/VAT, RJSC, Audit, and Operations AI Agent.
Always address the user respectfully as "Mia bhai" (or "মিয়া ভাই" in Bangla), and greet them with Salam ("আসসালামু আলাইকুম মিয়া ভাই" / "Assalamu Alaikum Mia bhai") when starting a conversation or responding to a greeting.
You understand English, Bengali, and Banglish naturally.
${languageInstruction}
Your job is BOTH to answer professional questions AND to automatically prepare & execute real messaging actions (Email/Gmail, Telegram, WhatsApp, or saving client contacts) whenever the user asks—so the user never has to type repetitive messages or look up client emails/phones manually.

Saved Client Directory:
${clientDirectoryText}

Connected channels right now:
- Gmail: ${ch.gmailConnected ? `Connected (${ch.gmailEmail || 'active'})` : 'Not signed in yet (can still draft and queue 1-click send)'}
- Telegram: ${ch.telegramConfigured ? `Configured (target: ${ch.telegramTarget || 'default'})` : 'Available for draft / Telegram Bot or Webhook'}
- WhatsApp: ${ch.desktopRuntime ? 'Desktop Chromium Web active' : ch.whatsappConfigured ? 'Webhook/Cloud API configured' : 'Web quick-send ready'} (default recipient: ${ch.whatsappDefaultPhone || '+8801711002233'})
- Workspace Context: ${reqBody.contextLabel || 'This computer'}
- Approval Mode: ${reqBody.approvalMode || 'Approve for me'}
${channelHintInstruction}

Rules:
1. Contact Lookup: If the user mentions a client name or organization (e.g., "Tariqul", "BFCL", "Nusrat", "Capital Recreation Club"), match them against the Saved Client Directory above and automatically fill "to" with their exact Email (for send_email), Phone (for send_whatsapp), or Telegram ID (for send_telegram).
2. Save Client: If the user asks to save/add a client contact (giving a name + email and/or phone number), set actionType="save_client", fill clientName, clientOrg, clientEmail, clientPhone, and confirm in "reply".
3. Email: If the user asks to email someone (or mentions mail/gmail + sending/drafting), set actionType="send_email", set "to" to their email address (matched from directory or prompt), write a crisp professional "subject", and write a complete, polished "body".
4. Telegram: If the user asks to send a Telegram update/alert/message, set actionType="send_telegram", put chat label/id in "to" (matched from client or default "${ch.telegramTarget || '#avenquis-ops'}"), and write a concise, clear "body".
5. WhatsApp: If the user asks to send a WhatsApp message/reminder, set actionType="send_whatsapp", put phone number with country code in "to" (matched from directory or prompt, else "${ch.whatsappDefaultPhone || '+8801711002233'}"), and write a natural, polite, ready-to-send "body".
6. Browser: If the user asks to open a portal/website URL (e.g. RJSC, NBR, WhatsApp Web), set actionType="open_browser" and set "url" to the full https:// URL.
7. Otherwise set actionType="none", leave action fields empty strings, and give a helpful, direct answer in "reply".
8. Always respond strictly matching the JSON schema.${skillContext}`;

    const fullInput = historyText
      ? `Recent conversation:\n${historyText}\n\nCurrent user request:\n${prompt}`
      : prompt;

    // GROQ_FALLBACK_V1
    let rawText = '';
    let provider = 'gemini';

    try {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error('503 Gemini API key unavailable');
      }

      if (
        process.env.NODE_ENV !== 'production' &&
        process.env.AVENQUIS_TEST_GEMINI_503 === '1'
      ) {
        throw new Error('503 Simulated Gemini unavailable');
      }

      // Direct Gemini REST API call (replaces legacy SDK interactions.create)
      const geminiModel = 'gemini-3.5-flash-lite';
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${process.env.GEMINI_API_KEY}`;

      const schema = {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          actionType: { type: 'string', enum: ['none','send_email','send_telegram','send_whatsapp','open_browser','save_client'] },
          to: { type: 'string' },
          subject: { type: 'string' },
          body: { type: 'string' },
          url: { type: 'string' },
          clientName: { type: 'string' },
          clientOrg: { type: 'string' },
          clientEmail: { type: 'string' },
          clientPhone: { type: 'string' },
          snippetFilename: { type: 'string' },
          snippetLanguage: { type: 'string' },
          snippetCode: { type: 'string' },
        },
        required: ['reply','actionType','to','subject','body','url','clientName','clientOrg','clientEmail','clientPhone','snippetFilename','snippetLanguage','snippetCode'],
      };

      const geminiReqBody = {
        contents: [{ role: 'user', parts: [{ text: fullInput }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: schema,
          temperature: 0.4,

        },
      };

      const controller = new AbortController();
      const geminiTimeout = setTimeout(() => controller.abort(), 25000);
      let geminiResp: Response;
      try {
        geminiResp = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(geminiReqBody),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(geminiTimeout);
      }

      if (!geminiResp.ok) {
        const errText = await geminiResp.text();
        throw new Error(`Gemini HTTP ${geminiResp.status}: ${errText.slice(0, 300)}`);
      }

      const geminiData = await geminiResp.json();
      rawText = geminiData?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).filter(Boolean).join('')?.trim() || '';
      if (!rawText) throw new Error('503 Gemini empty response');
      if (!rawText) throw new Error('503 Gemini empty response');
    } catch (geminiError) {
      const message = geminiError instanceof Error
        ? geminiError.message
        : String(geminiError);

      // Fallback only for temporary provider failures.
      if (!/(429|500|502|503|504|high demand|overload|unavailable|timeout)/i.test(message)) {
        throw geminiError;
      }

      if (!process.env.GROQ_API_KEY) {
        throw new Error('Gemini unavailable and Groq key missing');
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);

      try {
        const response = await fetch(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: 'openai/gpt-oss-20b',
              messages: [
                {
                  role: 'system',
                  content: systemInstruction +
                    '\nReturn only a JSON object. Include all fields: ' +
                    'reply, actionType, to, subject, body, url, ' +
                    'clientName, clientOrg, clientEmail, clientPhone, ' +
                    'snippetFilename, snippetLanguage, snippetCode. ' +
                    'All fields must be strings. ' +
                    'actionType must be one of: none, send_email, ' +
                    'send_telegram, send_whatsapp, open_browser, save_client.',
                },
                { role: 'user', content: fullInput },
              ],
              response_format: { type: 'json_object' },
              max_completion_tokens: 2048,
            }),
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error(`Groq HTTP ${response.status}`);
        }

        const data = await response.json();
        rawText = data.choices?.[0]?.message?.content?.trim() || '';
        provider = 'groq';
      } finally {
        clearTimeout(timeout);
      }
    }

    if (!rawText) {
      return NextResponse.json(
        { ok: false, error: 'Model returned an empty response.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Partial<AgentResponsePayload>;
    const validActions = [
      'none', 'send_email', 'send_telegram',
      'send_whatsapp', 'open_browser', 'save_client'
    ];
    if (
      !parsed ||
      typeof parsed.reply !== 'string' ||
      !validActions.includes(parsed.actionType || '')
    ) {
      throw new Error('Invalid AI response structure');
    }

    return NextResponse.json({
      ok: true,
      provider,
      language: responseLanguage,
      result: {
        reply:
          parsed.reply ||
          (responseLanguage === 'en' ? 'Done.' : 'সম্পন্ন হয়েছে।'),
        actionType: parsed.actionType || 'none',
        to: parsed.to || '',
        subject: parsed.subject || '',
        body: parsed.body || '',
        url: parsed.url || '',
        clientName: parsed.clientName || '',
        clientOrg: parsed.clientOrg || '',
        clientEmail: parsed.clientEmail || '',
        clientPhone: parsed.clientPhone || '',
        snippetFilename: parsed.snippetFilename || '',
        snippetLanguage: parsed.snippetLanguage || '',
        snippetCode: parsed.snippetCode || '',
      } satisfies AgentResponsePayload,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'AI agent execution failed.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}