import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getConfiguredApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY' || raw.length < 10) {
    return null;
  }
  return raw;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/skyfarm/status', (_req, res) => {
    const connected = Boolean(getConfiguredApiKey());
    res.json({
      connected,
      model: connected ? 'gemini-4-hydrogen' : null,
      mode: connected ? 'model' : 'demonstration',
    });
  });

  app.post('/api/skyfarm/analyze', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      return res.status(200).json({
        connected: false,
        mode: 'demonstration',
        message: 'No live AI model API key is configured on the server.',
      });
    }

    const { imageBase64, mimeType, cropName, sectorLabel } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      return res.status(400).json({
        error: 'Missing plant image payload for inspection.',
      });
    }

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: typeof mimeType === 'string' && mimeType ? mimeType : 'image/png',
                data: cleanBase64,
              },
            },
            {
              text: `Inspect this agricultural leaf capture from ${sectorLabel || 'crop sector'} (${cropName || 'crop specimen'}). Identify visible foliar condition, morphological indicators, calibrated confidence percentage (e.g. "86%"), severity tier, and practical agronomic recommendations. Be accurate and conservative if the image is schematic or ambiguous.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are an agricultural plant pathology vision assistant. Analyze the provided leaf image conservatively. Return concise, grounded JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: {
                type: Type.STRING,
                description: 'Primary observed foliar condition or disease classification.',
              },
              confidence: {
                type: Type.STRING,
                description: 'Estimated visual confidence formatted as a percentage or bounded range.',
              },
              severity: {
                type: Type.STRING,
                description: 'Observed severity level (Nominal, Mild, Moderate, Elevated).',
              },
              observedFeatures: {
                type: Type.STRING,
                description: 'Concise description of visible leaf texture, spots, or healthy tissue.',
              },
              recommendations: {
                type: Type.STRING,
                description: 'Actionable field inspection or agronomic recommendations.',
              },
            },
            required: [
              'diagnosis',
              'confidence',
              'severity',
              'observedFeatures',
              'recommendations',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      return res.json({
        connected: true,
        mode: 'model',
        model: 'gemini-4-hydrogen',
        result: {
          diagnosis: String(parsed.diagnosis || 'Indeterminate foliar sample'),
          confidence: String(parsed.confidence || 'Not reported'),
          severity: String(parsed.severity || 'Unspecified'),
          observedFeatures: String(parsed.observedFeatures || ''),
          recommendations: String(parsed.recommendations || ''),
        },
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Upstream plant vision request failed.';
      return res.status(502).json({
        connected: true,
        error: msg,
      });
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
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
