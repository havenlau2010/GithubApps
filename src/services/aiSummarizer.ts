import { AISummary, AppSettings } from '../types';

export class AISummarizerService {
  /**
   * Main entry point: summarize repository features from description, topics, and README snippet.
   */
  static async summarize(
    name: string,
    description: string,
    topics: string[],
    readmeSnippet: string,
    settings: AppSettings
  ): Promise<AISummary> {
    const provider = settings.aiProvider;

    try {
      if (provider === 'gemini' && settings.geminiApiKey) {
        return await this.summarizeWithGemini(name, description, topics, readmeSnippet, settings);
      } else if (provider === 'openai' && settings.openaiApiKey) {
        return await this.summarizeWithOpenAI(name, description, topics, readmeSnippet, settings);
      } else if (provider === 'ollama') {
        return await this.summarizeWithOllama(name, description, topics, readmeSnippet, settings);
      }
    } catch (err) {
      console.warn(`AI Provider ${provider} failed, falling back to rule-based summary:`, err);
    }

    return this.generateFallback(name, description, topics);
  }

  /**
   * System & User prompt builder
   */
  private static buildPrompt(name: string, description: string, topics: string[], readmeSnippet: string): string {
    return `你是一位顶级软件架构师与产品体验专家。请根据以下 GitHub 开源项目的基本信息和 README 摘要，提炼该工具的核心功能知识画像。

【项目名称】: ${name}
【官方描述】: ${description || '无'}
【标签 Topics】: ${topics.join(', ') || '无'}
【README 截选】:
${readmeSnippet || '无详细 README'}

【要求】:
请严格以 JSON 格式输出，不要包含 Markdown 标记或多余文字。JSON 必须包含以下 4 个字段：
1. "oneSentence": 严谨精炼的中文一句话核心功能定位（30字以内，点明本质：它是什么、解决什么核心痛点）。
2. "coreFeatures": 数组，3~4条核心特性清单（每条15字以内）。
3. "useCases": 该工具最适合在何种实际工作/生活场景下唤起使用（25字以内）。
4. "tags": 数组，3~5个精炼的功能/分类标签（如：["图片压缩", "WebP", "GUI", "离线效率"]）。

JSON 格式示例：
{
  "oneSentence": "轻量级高性能无损图片与动图压缩工具",
  "coreFeatures": ["支持 PNG/JPEG/WebP/GIF 批量无损压缩", "直观对比压缩前后画质与体积", "免安装即点即用"],
  "useCases": "网页开发配图优化、博客文章插图减小体积时使用",
  "tags": ["图片压缩", "GUI", "格式转换", "前端优化"]
}`;
  }

  /**
   * Clean JSON response from LLMs that might wrap in ```json ... ```
   */
  private static parseJsonResponse(rawText: string): any {
    const cleaned = rawText
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();
    return JSON.parse(cleaned);
  }

  /**
   * Gemini API integration
   */
  private static async summarizeWithGemini(
    name: string,
    description: string,
    topics: string[],
    readmeSnippet: string,
    settings: AppSettings
  ): Promise<AISummary> {
    const model = settings.geminiModel || 'gemini-1.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${settings.geminiApiKey}`;

    const prompt = this.buildPrompt(name, description, topics, readmeSnippet);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini API Error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini');

    const parsed = this.parseJsonResponse(text);
    return {
      oneSentence: parsed.oneSentence || description || name,
      coreFeatures: parsed.coreFeatures || [],
      useCases: parsed.useCases || '',
      tags: parsed.tags || topics.slice(0, 4),
      generatedBy: 'gemini',
    };
  }

  /**
   * OpenAI & Compatible API (DeepSeek, Qwen, Moonshot, OpenRouter, etc.)
   */
  private static async summarizeWithOpenAI(
    name: string,
    description: string,
    topics: string[],
    readmeSnippet: string,
    settings: AppSettings
  ): Promise<AISummary> {
    const baseUrl = (settings.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = settings.openaiModel || 'gpt-4o-mini';
    const prompt = this.buildPrompt(name, description, topics, readmeSnippet);

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.openaiApiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You are a professional software analyst. Respond strictly in valid JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI API Error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty response from OpenAI');

    const parsed = this.parseJsonResponse(text);
    return {
      oneSentence: parsed.oneSentence || description || name,
      coreFeatures: parsed.coreFeatures || [],
      useCases: parsed.useCases || '',
      tags: parsed.tags || topics.slice(0, 4),
      generatedBy: 'openai',
    };
  }

  /**
   * Local Ollama API (e.g. http://localhost:11434)
   */
  private static async summarizeWithOllama(
    name: string,
    description: string,
    topics: string[],
    readmeSnippet: string,
    settings: AppSettings
  ): Promise<AISummary> {
    const baseUrl = (settings.ollamaBaseUrl || 'http://localhost:11434').replace(/\/+$/, '');
    const model = settings.ollamaModel || 'qwen2.5:7b';
    const prompt = this.buildPrompt(name, description, topics, readmeSnippet);

    const res = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        format: 'json',
      }),
    });

    if (!res.ok) {
      throw new Error(`Ollama API Error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    const text = data.response;
    if (!text) throw new Error('Empty response from Ollama');

    const parsed = this.parseJsonResponse(text);
    return {
      oneSentence: parsed.oneSentence || description || name,
      coreFeatures: parsed.coreFeatures || [],
      useCases: parsed.useCases || '',
      tags: parsed.tags || topics.slice(0, 4),
      generatedBy: 'ollama',
    };
  }

  /**
   * Fallback heuristic summary when no LLM is configured or request fails
   */
  static generateFallback(name: string, description: string, topics: string[]): AISummary {
    const fallbackTags = topics.length > 0 ? topics.slice(0, 5) : ['开源工具', 'Windows'];
    return {
      oneSentence: description ? description.slice(0, 80) : `${name} - GitHub 开源工具`,
      coreFeatures: [
        description ? `基本功能：${description.slice(0, 50)}` : '开源实用工具',
        '来自 GitHub 社区的高星开源项目',
        '支持快捷启动与生命周期管理',
      ],
      useCases: '日常开发与电脑效率提升场景',
      tags: fallbackTags,
      generatedBy: 'fallback',
    };
  }
}
