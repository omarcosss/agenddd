/**
 * How a business talks to its clients. The values are stored as they are
 * (`tenant.tone_of_voice`); the instruction of each is what the model reads.
 */
export const TONES_OF_VOICE = [
  'formal',
  'neutro',
  'descontraido_direto',
  'descontraido_acolhedor',
] as const;
export type ToneOfVoice = (typeof TONES_OF_VOICE)[number];

export const DEFAULT_TONE_OF_VOICE: ToneOfVoice = 'neutro';

export const BUSINESS_DESCRIPTION_MAX_LENGTH = 300;

export const TONE_INSTRUCTIONS: Record<ToneOfVoice, string> = {
  formal:
    'Formal: cordial and impersonal, complete sentences, no slang and no emojis.',
  neutro: 'Neutral: clear and cordial, without excessive formality.',
  descontraido_direto:
    'Casual and direct: informal, lean language, short sentences, straight to the point.',
  descontraido_acolhedor:
    'Casual and warm: informal, caring language that values the care and the ' +
    "experience of the person's visit; it may open with one welcoming sentence.",
};
