const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const { deductTokens, hasEnoughTokens } = require('../services/tokenService');
const db = require('../config/database');

const router = Router();

const FREE_MODELS = [
  'openai/gpt-oss-120b:free',
  'openai/gpt-oss-20b:free',
  'nvidia/nemotron-3-super-120b-a12b:free',
  'nvidia/nemotron-3-nano-30b-a3b:free',
  'nvidia/nemotron-nano-9b-v2:free',
  'nvidia/nemotron-nano-12b-v2-vl:free',
  'minimax/minimax-m2.5:free',
  'arcee-ai/trinity-mini:free',
  'arcee-ai/trinity-large-preview:free',
  'z-ai/glm-4.5-air:free',
  'qwen/qwen3-coder:free',
  'qwen/qwen3-next-80b-a3b-instruct:free',
  'qwen/qwen3-4b:free',
  'stepfun/step-3.5-flash:free',
  'liquid/lfm-2.5-1.2b-thinking:free',
  'liquid/lfm-2.5-1.2b-instruct:free',
  'google/gemma-3-27b-it:free',
  'google/gemma-3-12b-it:free',
  'google/gemma-3-4b-it:free',
  'google/gemma-3n-e4b-it:free',
  'google/gemma-3n-e2b-it:free',
  'mistralai/mistral-small-3.1-24b-instruct:free',
  'nousresearch/hermes-3-llama-3.1-405b:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'meta-llama/llama-3.2-3b-instruct:free',
  'cognitivecomputations/dolphin-mistral-24b-venice-edition:free',
];

async function callAI(prompt, systemPrompt = '') {
  const KIRO_URL = process.env.KIRO_GATEWAY_URL || 'http://localhost:8000/v1';
  const KIRO_KEY = process.env.KIRO_API_KEY || '';
  const primaryModel = process.env.LLM_MODEL || FREE_MODELS[0];

  const allModels = [primaryModel, ...FREE_MODELS.filter(m => m !== primaryModel)];

  const lastErrors = [];
  for (const model of allModels) {
    try {
      const response = await fetch(`${KIRO_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${KIRO_KEY}`,
          'HTTP-Referer': 'https://pipelinehub.app',
          'X-Title': 'PipelineHub',
        },
        body: JSON.stringify({
          model,
          messages: [
            ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
        }),
      });

      const rawText = await response.text();

      let data;
      try { data = JSON.parse(rawText); } catch {
        console.warn(`[AI] ${model} → non-JSON, skipping`);
        continue;
      }

      if (!response.ok) {
        const errMsg = `${model} → ${response.status}: ${data?.error?.message || rawText.slice(0, 150)}`;
        console.warn(`[AI] ${errMsg}`);
        lastErrors.push(errMsg);
        continue;
      }

      // Handle thinking models that wrap content in <think> tags
      let content = data.choices?.[0]?.message?.content || data.choices?.[0]?.message?.reasoning;
      if (content) {
        content = content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      }

      if (!content) {
        console.warn(`[AI] ${model} → empty content, skipping`);
        lastErrors.push(`${model} → empty content`);
        continue;
      }

      console.log(`[AI] ✓ responded: ${model}`);
      return content;
    } catch (err) {
      console.warn(`[AI] ${model} → threw: ${err.message}`);
      lastErrors.push(`${model} → ${err.message}`);
    }
  }

  const summary = lastErrors.slice(0, 3).join(' | ');
  throw new Error(`All AI models failed: ${summary}`);
}

// GET /api/script-pipeline/debug — test AI connectivity
router.get('/debug', authenticate, async (req, res) => {
  const KIRO_URL = process.env.KIRO_GATEWAY_URL || 'http://localhost:8000/v1';
  const KIRO_KEY = process.env.KIRO_API_KEY || '';
  const model = FREE_MODELS[0];

  try {
    const response = await fetch(`${KIRO_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${KIRO_KEY}`,
        'HTTP-Referer': 'https://pipelinehub.app',
        'X-Title': 'PipelineHub',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Say "ok".' }],
        temperature: 0.1,
      }),
    });
    const rawText = await response.text();
    res.json({ status: response.status, ok: response.ok, model, raw: rawText.slice(0, 300) });
  } catch (err) {
    res.json({ error: err.message });
  }
});

// POST /api/script-pipeline/generate
router.post('/generate', authenticate, async (req, res) => {
  try {
    const { topic, youtubeLink, customMessage } = req.body;
    const userId = req.user.id;

    if (!topic && !youtubeLink) {
      return res.status(400).json({ success: false, error: 'Topic or YouTube link is required' });
    }

    // Check token balance
    let hasTokens;
    try {
      hasTokens = await hasEnoughTokens(userId, 100);
    } catch (dbErr) {
      console.error('[generate] token check failed:', dbErr.message);
      return res.status(500).json({ success: false, error: `Token check failed: ${dbErr.message}` });
    }

    if (!hasTokens) {
      return res.status(402).json({ success: false, error: 'Insufficient tokens. Please upgrade your plan.' });
    }

    // Build prompt
    let prompt = `Generate a compelling YouTube script about: ${topic}\n\n`;
    
    if (youtubeLink) {
      prompt += `Reference video: ${youtubeLink}\n\n`;
    }
    
    if (customMessage) {
      prompt += `Additional instructions: ${customMessage}\n\n`;
    }

    prompt += `
Requirements:
- Duration: 8-12 minutes
- Engaging hook in first 10 seconds
- Clear structure with intro, main content, and conclusion
- Include call-to-action
- Conversational and engaging tone
- Hindi language preferred

Format the script with clear sections and timestamps.
`;

    const systemPrompt = `You are an expert YouTube script writer. Create engaging, well-structured scripts that capture audience attention and deliver value.`;

    const script = await callAI(prompt, systemPrompt);

    // Deduct tokens
    await deductTokens(userId, 100, 'script_generation', {
      topic,
      youtubeLink,
    });

    res.json({
      success: true,
      script,
    });
  } catch (error) {
    console.error('Script generation error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate script',
    });
  }
});

// POST /api/script-pipeline/review
router.post('/review', authenticate, async (req, res) => {
  try {
    const { script, topic } = req.body;
    const userId = req.user.id;

    if (!script) {
      return res.status(400).json({
        success: false,
        error: 'Script is required',
      });
    }

    // Check token balance (50 tokens for review)
    const hasTokens = await hasEnoughTokens(userId, 50);
    if (!hasTokens) {
      return res.status(402).json({
        success: false,
        error: 'Insufficient tokens. Please upgrade your plan.',
      });
    }

    const prompt = `Review this YouTube script and provide detailed feedback:

Topic: ${topic}

Script:
${script}

Provide:
1. Overall rating (1-5)
2. Detailed feedback on strengths and weaknesses
3. Specific suggestions for improvement

Format your response as JSON:
{
  "rating": <number 1-5>,
  "feedback": "<detailed feedback>",
  "suggestions": ["<suggestion 1>", "<suggestion 2>", ...]
}
`;

    const systemPrompt = `You are an expert YouTube script reviewer. Analyze scripts critically and provide constructive feedback to improve engagement, clarity, and impact.`;

    const reviewText = await callAI(prompt, systemPrompt);

    // Parse JSON response
    let review;
    try {
      // Extract JSON from response (in case there's extra text)
      const jsonMatch = reviewText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        review = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch (parseError) {
      // Fallback if JSON parsing fails
      review = {
        rating: 3,
        feedback: reviewText,
        suggestions: ['Consider improving the structure', 'Add more engaging elements'],
      };
    }

    // Deduct tokens
    await deductTokens(userId, 50, 'script_review', { topic });

    res.json({
      success: true,
      review,
    });
  } catch (error) {
    console.error('Script review error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to review script',
    });
  }
});

// POST /api/script-pipeline/regenerate
router.post('/regenerate', authenticate, async (req, res) => {
  try {
    const { topic, youtubeLink, customMessage, previousScript, reviewFeedback } = req.body;
    const userId = req.user.id;

    if (!previousScript || !reviewFeedback) {
      return res.status(400).json({
        success: false,
        error: 'Previous script and review feedback are required',
      });
    }

    // Check token balance (100 tokens for regeneration)
    const hasTokens = await hasEnoughTokens(userId, 100);
    if (!hasTokens) {
      return res.status(402).json({
        success: false,
        error: 'Insufficient tokens. Please upgrade your plan.',
      });
    }

    const prompt = `Regenerate this YouTube script based on the review feedback:

Topic: ${topic}
${youtubeLink ? `Reference: ${youtubeLink}` : ''}
${customMessage ? `Instructions: ${customMessage}` : ''}

Previous Script:
${previousScript}

Review Feedback:
${reviewFeedback}

Generate an improved version that addresses the feedback while maintaining the core message and structure.
`;

    const systemPrompt = `You are an expert YouTube script writer. Improve scripts based on feedback while maintaining quality and engagement.`;

    const script = await callAI(prompt, systemPrompt);

    // Deduct tokens
    await deductTokens(userId, 100, 'script_regeneration', { topic });

    res.json({
      success: true,
      script,
    });
  } catch (error) {
    console.error('Script regeneration error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to regenerate script',
    });
  }
});

// POST /api/script-pipeline/finalize
router.post('/finalize', authenticate, async (req, res) => {
  try {
    const { script, topic } = req.body;
    const userId = req.user.id;

    if (!script) {
      return res.status(400).json({
        success: false,
        error: 'Script is required',
      });
    }

    // Check token balance (150 tokens for finalization)
    const hasTokens = await hasEnoughTokens(userId, 150);
    if (!hasTokens) {
      return res.status(402).json({
        success: false,
        error: 'Insufficient tokens. Please upgrade your plan.',
      });
    }

    // Generate scene prompts, title, and thumbnail in one call
    const finalizePrompt = `Based on this YouTube script, generate the following in a single JSON response:

Topic: ${topic}
Script:
${script}

Return ONLY valid JSON in this exact format:
{
  "title": "<catchy SEO-optimized YouTube title, max 60 chars>",
  "scenePrompts": ["<vivid image prompt 1>", "<vivid image prompt 2>", "<vivid image prompt 3>", "<vivid image prompt 4>", "<vivid image prompt 5>"],
  "thumbnailPrompt": "<detailed AI image generation prompt for YouTube thumbnail>"
}`;

    const finalizeText = await callAI(finalizePrompt);

    let scenePrompts, title, thumbnailPromptText;
    try {
      const jsonMatch = finalizeText.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(jsonMatch[0]);
      scenePrompts = parsed.scenePrompts || [];
      title = (parsed.title || topic).replace(/^["']|["']$/g, '').trim();
      thumbnailPromptText = parsed.thumbnailPrompt || '';
    } catch {
      scenePrompts = ['Scene 1', 'Scene 2', 'Scene 3'];
      title = topic;
      thumbnailPromptText = `YouTube thumbnail for: ${topic}`;
    }

    // Deduct tokens
    await deductTokens(userId, 150, 'script_finalization', { topic });

    // Auto-save project
    try {
      await db.query(
        `INSERT INTO projects (user_id, type, title, summary, metadata)
         VALUES ($1, 'script_generator', $2, $3, $4)`,
        [
          userId,
          title,
          `YouTube script: ${title}`,
          JSON.stringify({ topic, script, scenePrompts, thumbnailPrompt: thumbnailPromptText }),
        ]
      );
    } catch (dbErr) {
      console.error('Failed to save project:', dbErr);
    }

    res.json({
      success: true,
      scenePrompts,
      title,
      thumbnailPrompt: thumbnailPromptText,
    });
  } catch (error) {
    console.error('Script finalization error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to finalize script',
    });
  }
});

module.exports = router;
