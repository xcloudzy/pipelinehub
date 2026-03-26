const { Router } = require('express');
const { authenticate } = require('../middleware/auth');
const { deductTokens, hasEnoughTokens } = require('../services/tokenService');

const router = Router();

// Mock AI service - replace with actual Kiro Gateway calls
async function callAI(prompt, systemPrompt = '') {
  const KIRO_URL = process.env.KIRO_GATEWAY_URL || 'http://localhost:8000/v1';
  const KIRO_KEY = process.env.KIRO_API_KEY || '';

  try {
    const response = await fetch(`${KIRO_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${KIRO_KEY}`,
      },
      body: JSON.stringify({
        model: 'qwen3-coder-next',
        messages: [
          ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      throw new Error(`AI API error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error('AI call failed:', error);
    throw new Error('Failed to generate AI response');
  }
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

    // Generate scene prompts
    const scenePromptsPrompt = `Based on this YouTube script, generate 5-8 scene/image prompts for visual content:

Script:
${script}

Generate detailed image prompts that capture key moments and concepts. Each prompt should be vivid and specific for AI image generation.

Format as JSON array:
["<prompt 1>", "<prompt 2>", ...]
`;

    const scenePromptsText = await callAI(scenePromptsPrompt);
    let scenePrompts;
    try {
      const jsonMatch = scenePromptsText.match(/\[[\s\S]*\]/);
      scenePrompts = jsonMatch ? JSON.parse(jsonMatch[0]) : [];
    } catch {
      scenePrompts = ['Scene 1', 'Scene 2', 'Scene 3'];
    }

    // Generate title
    const titlePrompt = `Generate a catchy, SEO-optimized YouTube title for this script:

Topic: ${topic}

Script summary:
${script.substring(0, 500)}...

Generate ONE compelling title (max 60 characters) that will get clicks.
`;

    const title = (await callAI(titlePrompt)).trim().replace(/^["']|["']$/g, '');

    // Generate thumbnail prompt
    const thumbnailPrompt = `Generate a detailed image prompt for a YouTube thumbnail based on this script:

Topic: ${topic}
Title: ${title}

Script:
${script.substring(0, 500)}...

Create a vivid, specific prompt for AI image generation that will create an eye-catching thumbnail.
`;

    const thumbnailPromptText = (await callAI(thumbnailPrompt)).trim();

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
