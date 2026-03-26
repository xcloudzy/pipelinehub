const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const { deductTokens, hasEnoughTokens } = require('../services/tokenService');

const router = Router();

const FREE_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'mistralai/mistral-small-3.1-24b-instruct:free',
  'google/gemma-3-27b-it:free',
  'nousresearch/hermes-3-llama-3.1-405b:free',
  'qwen/qwen3-4b:free',
  'openai/gpt-oss-120b:free',
  'openai/gpt-oss-20b:free',
  'qwen/qwen3-coder:free',
  'nvidia/nemotron-3-super-120b-a12b:free',
  'google/gemma-3-12b-it:free',
  'google/gemma-3-4b-it:free',
  'meta-llama/llama-3.2-3b-instruct:free',
  'arcee-ai/trinity-large-preview:free',
  'stepfun/step-3.5-flash:free',
  'z-ai/glm-4.5-air:free',
];

async function callAI(prompt, systemPrompt = '') {
  const KIRO_URL = process.env.KIRO_GATEWAY_URL || 'http://localhost:8000/v1';
  const KIRO_KEY = process.env.KIRO_API_KEY || '';
  const primaryModel = process.env.LLM_MODEL;
  const models = primaryModel ? [primaryModel, ...FREE_MODELS.filter(m => m !== primaryModel)] : FREE_MODELS;

  let lastError;
  for (const model of models) {
    try {
      const response = await fetch(`${KIRO_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${KIRO_KEY}`,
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

      if (response.status === 429 || response.status === 404) {
        const errBody = await response.text();
        console.warn(`Model ${model} unavailable (${response.status}), trying next...`);
        lastError = new Error(`${model}: ${response.status}`);
        continue;
      }

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`AI API error: ${response.status} ${response.statusText} - ${errBody}`);
      }

      const data = await response.json();
      console.log(`AI response from model: ${model}`);
      return data.choices[0].message.content;
    } catch (error) {
      if (error.message.includes('429') || error.message.includes('404')) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }

  throw lastError || new Error('All AI models are currently unavailable. Please try again later.');
}

// POST /api/script-pipeline/generate
router.post('/generate', authenticate, async (req, res) => {
  try {
    const { topic, youtubeLink, customMessage } = req.body;
    const userId = req.user.id;

    if (!topic && !youtubeLink) {
      return res.status(400).json({
        success: false,
        error: 'Topic or YouTube link is required',
      });
    }

    // Check token balance (100 tokens for script generation)
    const hasTokens = await hasEnoughTokens(userId, 100);
    if (!hasTokens) {
      return res.status(402).json({
        success: false,
        error: 'Insufficient tokens. Please upgrade your plan.',
      });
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
