import express from 'express';
import { Readable } from 'stream';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

// Only signed-in users can use the AI proxy.
router.use(authenticateToken);

// Forwards OpenAI-compatible chat requests to Groq.
// The Groq key is read from the server environment, so it never reaches the browser.
router.post('/chat/completions', async (req, res) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'AI is not configured on the server.' });
  }

  try {
    const upstream = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(req.body),
    });

    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) {
      res.setHeader('Content-Type', contentType);
    }

    if (!upstream.body) {
      return res.end();
    }

    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', (error) => {
      console.error('AI stream error:', error);
      res.destroy(error);
    });
    stream.pipe(res);
  } catch (error) {
    console.error('AI proxy error:', error);
    res.status(502).json({ error: 'AI request failed.' });
  }
});

export default router;
