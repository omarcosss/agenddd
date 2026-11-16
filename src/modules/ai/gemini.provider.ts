import { GoogleGenAI } from '@google/genai';
import type { AiTextProvider, AiTextRequest } from './ai-text-provider.js';

/** Google Gemini through the official SDK, asked for schema-constrained JSON. */
export class GeminiProvider implements AiTextProvider {
  readonly name = 'gemini';
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async generateJson(request: AiTextRequest): Promise<string> {
    const response = await this.client.models.generateContent({
      model: this.model,
      contents: request.prompt,
      config: {
        systemInstruction: request.system,
        responseMimeType: 'application/json',
        responseJsonSchema: request.jsonSchema,
        abortSignal: request.signal,
        // Retries are counted by `AiService`, not hidden inside the SDK.
        httpOptions: { retryOptions: { attempts: 1 } },
      },
    });
    return response.text ?? '';
  }
}
