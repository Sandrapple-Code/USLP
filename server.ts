import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'The Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'AI service rate limit reached. Please wait a few seconds and try again.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Requested AI model (${MODEL_NAME}) was not found. Please check model availability.`,
    };
  }
  return {
    status: 502,
    message: 'Unable to reach the AI study engine right now. Please try again in a moment.',
  };
}

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

interface MaterialContextInput {
  courseCode: string;
  title: string;
  type: string;
  excerpt: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: MODEL_NAME });
  });

  app.post('/api/ai/chat', async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server. Please configure it in Settings > Secrets.',
        });
        return;
      }

      const {
        messages,
        materials = [],
        studentContext = 'B.Tech CSE, 5th Semester at MIT Manipal',
      } = req.body as {
        messages?: ChatMessageInput[];
        materials?: MaterialContextInput[];
        studentContext?: string;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Please provide at least one message.' });
        return;
      }

      const sanitizedMessages = messages
        .slice(-14)
        .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0);

      if (sanitizedMessages.length === 0) {
        res.status(400).json({ error: 'Message content cannot be empty.' });
        return;
      }

      const contextBlock =
        Array.isArray(materials) && materials.length > 0
          ? materials
              .slice(0, 8)
              .map(
                (m) =>
                  `- [${m.courseCode}] ${m.title} (${m.type}): ${m.excerpt}`
              )
              .join('\n')
          : 'No specific course files pinned. Answer using general B.Tech CSE 5th Semester MIT Manipal syllabus knowledge.';

      const systemInstruction = [
        'You are the MIT Manipal Academic Study Assistant for Manipal Institute of Technology (MIT), Manipal.',
        `Student Context: ${studentContext}.`,
        'Ground your explanations in the active MIT Manipal course materials listed below whenever relevant, and cite the course code (e.g., CSE 3153) when referencing a material.',
        'Use clear structure: concise paragraphs, bullet points, formulas/pseudocode when helpful, and exam-oriented tips aligned with MIT Manipal Mid-Sem (30 marks) and End-Sem (50 marks) patterns.',
        'Keep responses focused, accurate, and easy to scan (typically 120–320 words unless the user asks for a deep derivation).',
        '',
        'Active Course Materials in Context:',
        contextBlock,
      ].join('\n');

      const contents = sanitizedMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content.slice(0, 4000) }],
      }));

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Received an empty response from the AI model. Please retry.' });
        return;
      }

      res.json({
        reply,
        usedMaterials: Array.isArray(materials) ? materials.map((m) => `${m.courseCode}: ${m.title}`) : [],
      });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/generate-test', async (req, res) => {
    try {
      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server. Please configure it in Settings > Secrets.',
        });
        return;
      }

      const { subjectCode, subjectName, topics, difficulty, questionCount } = req.body as {
        subjectCode?: string;
        subjectName?: string;
        topics?: string[];
        difficulty?: 'Easy' | 'Medium' | 'Hard';
        questionCount?: number;
      };

      if (!subjectCode || !subjectName) {
        res.status(400).json({ error: 'Please select a subject before generating a test.' });
        return;
      }

      const safeCount = Math.min(Math.max(Number(questionCount) || 5, 3), 15);
      const safeDifficulty = ['Easy', 'Medium', 'Hard'].includes(String(difficulty))
        ? difficulty
        : 'Medium';
      const safeTopics =
        Array.isArray(topics) && topics.length > 0
          ? topics.slice(0, 8).join(', ')
          : 'Core syllabus fundamentals';

      const prompt = [
        `Generate a rigorous MIT Manipal B.Tech practice test for ${subjectCode} - ${subjectName}.`,
        `Topics to cover: ${safeTopics}.`,
        `Difficulty level: ${safeDifficulty}.`,
        `Number of multiple-choice questions: exactly ${safeCount}.`,
        'Requirements:',
        '- Each question must have exactly 4 distinct options.',
        '- correctIndex must be an integer 0, 1, 2, or 3 corresponding to the right option.',
        '- Provide a clear, concise academic explanation for why the correct option is right.',
        '- Tag each question with one of the requested topics.',
        '- Avoid ambiguous wording; make numerical/conceptual problems realistic for MIT Manipal engineering exams.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction:
            'You are an academic exam-setter at Manipal Institute of Technology (MIT), Manipal. Return strictly valid JSON adhering to the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Short descriptive title for the MIT practice quiz.',
              },
              estimatedMinutes: {
                type: Type.INTEGER,
                description: 'Suggested duration in minutes.',
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    topic: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['id', 'topic', 'prompt', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['title', 'estimatedMinutes', 'questions'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as {
        title?: string;
        estimatedMinutes?: number;
        questions?: Array<{
          id?: string;
          topic?: string;
          prompt?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };

      if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        res.status(502).json({ error: 'The AI returned an incomplete test. Please try generating again.' });
        return;
      }

      const normalizedQuestions = parsed.questions.slice(0, safeCount).map((q, idx) => {
        const opts = Array.isArray(q.options) && q.options.length >= 4
          ? q.options.slice(0, 4)
          : ['Option A', 'Option B', 'Option C', 'Option D'];
        const safeCorrect =
          typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < opts.length
            ? q.correctIndex
            : 0;
        return {
          id: q.id || `q-${idx + 1}`,
          topic: q.topic || (Array.isArray(topics) && topics[idx % topics.length]) || subjectName,
          prompt: q.prompt || `Question ${idx + 1}`,
          options: opts,
          correctIndex: safeCorrect,
          explanation: q.explanation || 'Review the corresponding lecture notes for the full derivation.',
        };
      });

      res.json({
        title: parsed.title || `${subjectCode} Practice Test (${safeDifficulty})`,
        subjectCode,
        subjectName,
        difficulty: safeDifficulty,
        estimatedMinutes: parsed.estimatedMinutes || Math.max(10, normalizedQuestions.length * 2),
        questions: normalizedQuestions,
      });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MIT Manipal Academic Portal running on http://localhost:${PORT}`);
  });
}

startServer();
