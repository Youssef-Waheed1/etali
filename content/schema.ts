// تعريف أشكال content (يقرى بالـ seed وبـ validate.py)
export interface Phrase { id: string; position: number; text_it: string; text_ar: string; pronunciation_ar: string; note_ar: string; audio_key: string | null; start_sec: number; }
export interface Card { id: string; position: number; front_it: string; back_ar: string; image_key: string | null; audio_key: string | null; }
export interface QuizItem { id: string; position: number; kind: 'meaning' | 'say' | 'scene' | 'listen'; question_ar: string; explanation_ar: string; audio_key: string | null; options: string[]; answer: number; }
export interface Lesson { id: string; trade_id: string; slug: string; title_ar: string; title_it: string; situation_ar: string; reviewed_by: string | null; reviewed_at: string | null; phrases: Phrase[]; cards: Card[]; quiz: QuizItem[]; }
export interface Trade { id: string; name_ar: string; name_it: string; sort_order: number; is_active: boolean; }
