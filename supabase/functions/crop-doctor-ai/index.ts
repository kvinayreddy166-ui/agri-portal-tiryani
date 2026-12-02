// =====================================================================
// crop-doctor-ai — Server-side Gemini 4 Hydrogen proxy (Edge Function)
// =====================================================================
// Keeps GEMINI_API_KEY server-side via Supabase secrets.
// Supports `action: 'health'` and `action: 'analyze'` (multimodal pest &
// disease diagnosis using Gemini Interactions API `gemini-4-hydrogen`).
// =====================================================================
import { corsHeaders, createAdminClient, errorResponse, json, verifyUser } from '../_shared/knowledge.ts';

const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1/interactions';
const API_REVISION = '2026-05-20';
const MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 6_000_000;
const REQUEST_TIMEOUT_MS = 45_000;

async function isAuthorizedRequest(req: Request): Promise<boolean> {
  const authHeader = req.headers.get('Authorization') ?? '';
  const apiKeyHeader = req.headers.get('apikey') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  if (supabaseAnonKey && (token === supabaseAnonKey || apiKeyHeader === supabaseAnonKey)) {
    return true;
  }
  if (!token) return false;

  try {
    const supabase = createAdminClient();
    const { user } = await verifyUser(req, supabase);
    return Boolean(user);
  } catch (err) {
    console.warn('[crop-doctor-ai] verifyUser failed:', err);
    return false;
  }
}

function buildDiagnosisPrompt(selectedCropKey?: string, fieldNotes?: string): string {
  const cropHint = selectedCropKey && selectedCropKey !== 'auto'
    ? `The farmer/officer indicated this is likely a ${selectedCropKey.toUpperCase()} crop.`
    : 'Detect the crop automatically from the plant morphology in the photo.';

  const notesHint = fieldNotes?.trim()
    ? `Additional field observations provided by officer/farmer: "${fieldNotes.trim().slice(0, 400)}".`
    : '';

  return `
You are a Senior Agricultural Scientist, Plant Pathologist, and Entomologist specialized in Indian agriculture, specifically Professor Jayashankar Telangana State Agricultural University (PJTSAU), ICAR, and Central Insecticides Board & Registration Committee (CIBRC) standards for Telangana and Deccan plateau crops (e.g. Cotton, Paddy/Rice, Chilli, Maize, Redgram, Greengram, Blackgram, Groundnut, Soybean, Sesamum, Sunflower).

TASK:
Examine the provided image of a plant/leaf/stem/root/fruit closely to identify any insect pest, plant disease (fungal, bacterial, viral), weed, or nutrient deficiency.
${cropHint}
${notesHint}

OUTPUT INSTRUCTIONS:
Return a strictly valid JSON object (no markdown code blocks, no text before or after).
The JSON MUST follow this schema:
{
  "crop_detected_en": "Crop name in English (e.g. Cotton, Paddy, Chilli)",
  "crop_detected_te": "Crop name in Telugu script (e.g. పత్తి, వరి, మిరప)",
  "category": "pest" | "disease" | "weed" | "nutrient" | "healthy" | "unknown",
  "name_en": "Common name of pest, disease or condition in English",
  "name_te": "Common name in Telugu script",
  "scientific_name": "Scientific binomial name if applicable",
  "severity": "low" | "medium" | "high",
  "confidence": 85,
  "affected_parts_en": "Leaves, tillers, stem, bolls, etc.",
  "affected_parts_te": "ఆకులు, పిలకలు, కాండం, కాయలు మొదలైనవి",
  "stage_en": "Vegetative, Flowering, Boll formation, Grain filling, etc.",
  "stage_te": "శాఖీయ దశ, పూత దశ, కాయ దశ, పాలు పోసుకునే దశ మొదలైనవి",
  "symptoms_en": "Clear explanation of visible symptoms identified in the image.",
  "symptoms_te": "చిత్రంలో కనిపించే లక్షణాల వివరణ (తెలుగులో).",
  "damage_en": "Potential crop damage, yield loss risk, and field impact.",
  "damage_te": "పంటకు కలిగే నష్టం మరియు దిగుబడి తగ్గే ప్రమాదం (తెలుగులో).",
  "favourable_conditions_en": "Weather, temperature, relative humidity, or irrigation practices that favor this problem.",
  "favourable_conditions_te": "ఈ సమస్య వ్యాప్తికి అనుకూల వాతావరణ పరిస్థితులు (తెలుగులో).",
  "etl": "Economic Threshold Level (ETL) if pest",
  "recommendations": [
    {
      "control_type": "chemical" | "biological" | "cultural" | "mechanical",
      "title_en": "Short recommendation title",
      "title_te": "సిఫార్సు శీర్షిక తెలుగులో",
      "description_en": "Actionable instructions for the officer/farmer.",
      "description_te": "రైతు పాటించవలసిన సూచనలు తెలుగులో.",
      "chemical_name": "CIBRC/PJTSAU approved chemical name or null",
      "formulation": "e.g. 10% SC, 25% EC, 75% WP or null",
      "dose_per_litre": "e.g. 0.5 ml / L or null",
      "dose_per_acre": "e.g. 94 ml / acre or null",
      "dose_per_tank_16l": "e.g. 8 ml / 16L tank or null",
      "dose_per_tank_20l": "e.g. 10 ml / 20L tank or null",
      "waiting_period": "Pre-harvest interval in days or null",
      "safety_note_en": "Safety precautions or null",
      "safety_note_te": "రక్షణ జాగ్రత్తలు తెలుగులో లేదా null"
    }
  ],
  "preventive_tips_en": ["Preventive practice 1", "Preventive practice 2"],
  "preventive_tips_te": ["ముందస్తు జాగ్రత్త 1", "ముందస్తు జాగ్రత్త 2"],
  "disclaimer_en": "Recommendations are based on standard PJTSAU & CIBRC agricultural advisories. Field officers and farmers should inspect the field and follow official product labels.",
  "disclaimer_te": "ఈ సూచనలు PJTSAU మరియు CIBRC అధికారిక మార్గదర్శకాల ఆధారంగా రూపొందించబడ్డాయి. దరఖాస్తు చేసే ముందు లేబుల్ సూచనలను పరిశీలించండి."
}

REQUIREMENTS:
1. Provide realistic, scientifically accurate CIBRC-registered active ingredients and PJTSAU dosage recommendations for Indian conditions.
2. If the plant appears healthy with no visible pest or disease, set category to "healthy" and provide agronomic maintenance tips.
3. If the image is not a plant or is too blurry to diagnose, set category to "unknown" and request a clearer close-up photo.
4. Always provide both English and proper Telugu script strings.
`.trim();
}

function extractTextFromInteraction(payload: Record<string, unknown>): string | null {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text;
  }
  if (Array.isArray(payload.steps)) {
    let combined = '';
    for (const step of payload.steps) {
      if (step && typeof step === 'object' && (step as Record<string, unknown>).type === 'model_output') {
        const content = (step as Record<string, unknown>).content;
        if (Array.isArray(content)) {
          for (const item of content) {
            if (item && typeof item === 'object' && (item as Record<string, unknown>).type === 'text') {
              const text = (item as Record<string, unknown>).text;
              if (typeof text === 'string') combined += text;
            }
          }
        }
      }
    }
    if (combined.trim()) return combined;
  }
  return null;
}

async function callGeminiDiagnosis(
  apiKey: string,
  promptText: string,
  imageBase64: string,
  mimeType: string
): Promise<{ rawText: string; modelUsed: string }> {
  let lastError = 'Gemini diagnosis failed.';

  for (const model of MODELS) {
    try {
      const res = await fetch(INTERACTIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': API_REVISION,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          model,
          store: false,
          input: [
            { type: 'text', text: promptText },
            { type: 'image', data: imageBase64, mime_type: mimeType },
          ],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
          },
        }),
      });

      if (res.status === 429) {
        throw new Error('RATE_LIMIT: Gemini API rate limit exceeded. Please wait a few seconds and try again.');
      }

      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        const rawText = extractTextFromInteraction(data);
        if (rawText) return { rawText, modelUsed: model };
      } else {
        const errJson = await res.json().catch(() => null);
        lastError = errJson?.error?.message || `Interactions API (${model}) HTTP ${res.status}`;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('RATE_LIMIT:')) throw err;
      lastError = msg;
    }
  }

  throw new Error(lastError);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse('POST only.', 405);

  try {
    if (!(await isAuthorizedRequest(req))) {
      return errorResponse('Authentication required.', 401);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const action = typeof body.action === 'string' ? body.action : 'analyze';
    const apiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();

    if (action === 'health') {
      return json({
        ok: Boolean(apiKey),
        configured: Boolean(apiKey),
        model: MODELS[0],
      });
    }

    if (action !== 'analyze') {
      return errorResponse('Unsupported action.', 400);
    }

    if (!apiKey) {
      return errorResponse('GEMINI_API_KEY is not configured on the server.', 503);
    }

    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    if (!imageBase64) {
      return errorResponse('imageBase64 is required.', 400);
    }
    if (imageBase64.length > MAX_BASE64_LENGTH) {
      return errorResponse('Image payload is too large. Please compress the photo before uploading.', 413);
    }

    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
    const mimeType = ALLOWED_MIME_TYPES.has(rawMime) ? rawMime : 'image/jpeg';
    const selectedCropKey = typeof body.selectedCropKey === 'string' ? body.selectedCropKey : undefined;
    const fieldNotes = typeof body.fieldNotes === 'string' ? body.fieldNotes : undefined;

    const promptText = buildDiagnosisPrompt(selectedCropKey, fieldNotes);
    const { rawText, modelUsed } = await callGeminiDiagnosis(apiKey, promptText, imageBase64, mimeType);

    return json({
      rawText,
      modelUsed,
      source: 'edge-function',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected server error.';
    if (msg.startsWith('RATE_LIMIT:')) {
      return errorResponse(msg.replace(/^RATE_LIMIT:\s*/, ''), 429);
    }
    console.error('[crop-doctor-ai] Error:', msg);
    return errorResponse(msg, 502);
  }
});
