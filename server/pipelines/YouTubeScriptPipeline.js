const BasePipeline = require('./BasePipeline');
const axios = require('axios');

/**
 * YouTube Script Pipeline
 * Mimics the 3-agent workflow: Keshav (research) → Aditya (script) → Pintu (images)
 */
class YouTubeScriptPipeline extends BasePipeline {
  constructor(runId, userId, config, inputData) {
    super(runId, userId, config, inputData);
    this.llmEndpoint = process.env.KIRO_GATEWAY_URL || 'http://localhost:8000/v1';
    this.apiKey = process.env.KIRO_API_KEY;
  }

  /**
   * Call LLM with token tracking
   */
  async callLLM(operation, prompt, model = 'qwen3-coder-next') {
    try {
      const response = await axios.post(
        `${this.llmEndpoint}/chat/completions`,
        {
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const result = response.data.choices[0].message.content;
      const tokensUsed = response.data.usage?.total_tokens || 0;

      // Log token usage
      await this.logTokens(operation, model, tokensUsed, {
        prompt_length: prompt.length,
        response_length: result.length,
      });

      return result;
    } catch (error) {
      console.error(`LLM call failed for ${operation}:`, error.message);
      throw error;
    }
  }

  /**
   * Phase 1: Research (Keshav)
   */
  async research() {
    await this.updateProgress(10, 'Starting research phase...');

    const researchPrompt = `You are Keshav, a research assistant for YouTube content.

Topic: ${this.inputData.topic || 'Generate interesting educational topics'}
Language: ${this.config.language || 'hindi'}

Task: Research and provide 10 interesting, trending topics related to the given area. Each topic should be:
- Engaging and clickable
- Educational value
- Suitable for 60-90 second videos
- Relevant to Indian audience

Format your response as a numbered list with brief descriptions.`;

    const researchResult = await this.callLLM('research', researchPrompt);
    
    await this.updateProgress(30, 'Research completed');
    return researchResult;
  }

  /**
   * Phase 2: Script Generation (Aditya)
   */
  async generateScript(selectedTopic) {
    await this.updateProgress(40, 'Generating script...');

    const scriptPrompt = `You are Aditya Kakkarz, a professional YouTube script writer.

Topic: ${selectedTopic}
Language: ${this.config.language || 'hindi'}
Length: ${this.config.script_length || 'medium'} (60-90 seconds)

Task: Write a compelling YouTube Short script with:
1. Hook (first 3 seconds)
2. Main content (educational/entertaining)
3. Call to action

Format:
[HOOK]
<opening line>

[MAIN]
<script content>

[CTA]
<call to action>

Write in conversational ${this.config.language || 'hindi'}.`;

    const script = await this.callLLM('script_generation', scriptPrompt);
    
    await this.updateProgress(70, 'Script generated');
    return script;
  }

  /**
   * Phase 3: Image Prompts (Pintu)
   */
  async generateImagePrompts(script) {
    await this.updateProgress(80, 'Generating image prompts...');

    const imagePrompt = `You are Pintu, an AI image prompt specialist.

Script:
${script}

Task: Generate 5-7 image prompts for this video script. Each prompt should:
- Describe a visual scene that matches the script
- Be detailed and specific
- Work well with AI image generators
- Be culturally appropriate for Indian audience

Format as numbered list.`;

    const imagePrompts = await this.callLLM('image_prompts', imagePrompt);
    
    await this.updateProgress(95, 'Image prompts generated');
    return imagePrompts;
  }

  /**
   * Execute the full pipeline
   */
  async execute() {
    console.log(`[YouTubeScript] Starting pipeline for run ${this.runId}`);

    // Phase 1: Research
    const researchResults = await this.research();

    // For demo, auto-select first topic
    // In production, this would wait for user selection
    const topicMatch = researchResults.match(/1\.\s*(.+?)(?:\n|$)/);
    const selectedTopic = topicMatch ? topicMatch[1] : this.inputData.topic || 'AI in 2026';

    // Phase 2: Script
    const script = await this.generateScript(selectedTopic);

    // Phase 3: Image prompts
    const imagePrompts = await this.generateImagePrompts(script);

    await this.updateProgress(100, 'Pipeline completed');

    return {
      topic: selectedTopic,
      research: researchResults,
      script,
      image_prompts: imagePrompts,
      completed_at: new Date().toISOString(),
    };
  }
}

module.exports = YouTubeScriptPipeline;
