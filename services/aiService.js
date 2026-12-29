/**
 * aiService.js — Optional Google Gemini calls: a daily plan and a weekly review.
 *
 * - The key goes in a header, never in the address.
 * - Your name, goals and tasks are never sent.
 * - Every answer is checked before it is used, and every failure has a clear reason.
 *   A failed call must never look like it worked.
 */

const { TYPES, cleanPlan } = require('./plan');

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT = 45000;

class AiError extends Error { }

const PLAN_SCHEMA = {
    type: 'object',
    properties: {
        summary: { type: 'string', description: 'One short sentence about the plan' },
        items: {
            type: 'array',
            minItems: 6,
            maxItems: 14,
            items: {
                type: 'object',
                properties: {
                    time: { type: 'string', description: '24-hour time as HH:MM' },
                    title: { type: 'string', description: 'Two to four words' },
                    detail: { type: 'string', description: 'One short, practical sentence' },
                    type: { type: 'string', enum: TYPES },
                },
                required: ['time', 'title', 'detail', 'type'],
            },
        },
        workout: { type: 'array', items: { type: 'string' }, maxItems: 6 },
        tips: { type: 'array', items: { type: 'string' }, maxItems: 4 },
    },
    required: ['summary', 'items', 'workout', 'tips'],
};

const REVIEW_SCHEMA = {
    type: 'object',
    properties: {
        headline: { type: 'string', description: 'At most eight words' },
        points: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
        tryNext: { type: 'string', description: 'One small, clear action for next week' },
    },
    required: ['headline', 'points', 'tryNext'],
};

function reasonFor(status, body) {
    const message = body?.error?.message || '';
    if (/api key not valid|API_KEY_INVALID/i.test(JSON.stringify(body || {}))) return 'Google says this API key is not valid. Check it in Settings.';
    if (status === 401 || status === 403) return 'This API key is not allowed to use Gemini. Check it in Google AI Studio.';
    if (status === 404) return 'This AI model is no longer available. Choose a newer model name in Settings.';
    if (status === 429) return 'You reached the limit of your Gemini key. Try again later.';
    if (status >= 500) return 'Google Gemini has a problem right now. Try again later.';
    return `Gemini refused the request${message ? `: ${message.slice(0, 160)}` : ` (error ${status})`}`;
}

async function request(prompt, schema, { key, model, fetch }) {
    const send = async (withSchema) => {
        const generationConfig = { responseMimeType: 'application/json', maxOutputTokens: 8192 };
        if (withSchema) generationConfig.responseJsonSchema = schema;
        let response;
        try {
            response = await fetch(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
                body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig }),
                signal: AbortSignal.timeout(TIMEOUT),
            });
        } catch (err) {
            throw new AiError(/^(Timeout|Abort)Error$/.test(err.name) ? 'Gemini took too long to answer. Try again.' : 'Could not reach Gemini. Check your internet connection.');
        }
        return { status: response.status, ok: response.ok, body: await response.json().catch(() => null) };
    };

    let result = await send(true);
    // Some models do not take a schema. The prompt describes the shape too, so ask once more without it.
    if (result.status === 400 && /schema/i.test(result.body?.error?.message || '')) result = await send(false);
    if (!result.ok) throw new AiError(reasonFor(result.status, result.body));

    const candidate = result.body?.candidates?.[0];
    const text = (candidate?.content?.parts || []).filter((part) => !part.thought).map((part) => part.text || '').join('');
    if (!text) throw new AiError('Gemini sent an empty answer. Try again.');
    try {
        return JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''));
    } catch {
        throw new AiError(candidate.finishReason === 'MAX_TOKENS' ? 'The answer from Gemini was cut off. Try again.' : 'Gemini sent an answer that could not be read. Try again.');
    }
}

/** Exactly what is sent for a plan. The app shows this list to the user. */
function planFacts(profile) {
    const facts = {
        age: profile.age, height_cm: profile.height_cm, weight_kg: profile.weight_kg,
        aim: profile.goal, work: profile.work_type, wake: profile.wake_time, sleep: profile.sleep_time, fitness: profile.workout_level,
    };
    return Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== null && value !== undefined && value !== ''));
}

async function generatePlan(profile, options) {
    const prompt = `Make a realistic daily plan for one person, using simple English.
Facts: ${JSON.stringify(planFacts(profile))}
Rules:
- Start at the wake time and end at the sleep time. Use 24-hour HH:MM times.
- Include three meals, one workout that fits the fitness level, two work blocks, one short rest and a wind-down.
- Give general wellness ideas only. No medical advice, calorie limits, supplements or medicines.
Answer with JSON: {"summary","items":[{"time","title","detail","type"}],"workout":[],"tips":[]}. "type" is one of ${TYPES.join(', ')}.`;
    const plan = cleanPlan(await request(prompt, PLAN_SCHEMA, options), { wake: profile.wake_time, source: 'ai' });
    if (!plan || plan.items.length < 4) throw new AiError('The plan from Gemini was not complete. Try again.');
    return plan;
}

async function reviewWeek(facts, options) {
    const prompt = `Write a short, friendly weekly review for a person who works at a computer, using simple English.
Weekly totals: ${JSON.stringify(facts)}
Rules:
- Use only these numbers. Do not guess reasons and do not invent facts. null means not recorded.
- Compare with the previous week only when it has data.
- No medical advice and no diagnosis.
Answer with JSON: {"headline","points":[2 to 4 short sentences],"tryNext"}.`;
    const raw = await request(prompt, REVIEW_SCHEMA, options);
    const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
    const review = {
        headline: text(raw?.headline, 120),
        points: (Array.isArray(raw?.points) ? raw.points : []).map((p) => text(p, 300)).filter(Boolean).slice(0, 4),
        tryNext: text(raw?.tryNext, 300),
    };
    if (!review.headline || !review.points.length || !review.tryNext) throw new AiError('The review from Gemini was not complete. Try again.');
    return review;
}

module.exports = { generatePlan, reviewWeek, planFacts, AiError };
