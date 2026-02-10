import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import yahooFinance from 'yahoo-finance2';
import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs';

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

import Groq from 'groq-sdk';

// ... (previous imports)

// Initialize AI Providers
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const groq = process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;

// ... (rest of setup)

const yf = new yahooFinance();

// Route: Get Stock Data
app.get('/api/stock/:symbol', async (req, res) => {
  try {
    let { symbol } = req.params;
    console.log(`[API] Fetching data for query: ${symbol}...`);

    // 1. Try to resolve symbol if it's a name (or Ensure correct symbol)
    try {
      const searchResult = await yf.search(symbol);
      if (searchResult.quotes && searchResult.quotes.length > 0) {
        const firstMatch = searchResult.quotes.find(q => q.isYaLf) || searchResult.quotes[0];
        // Only use the search result if it looks like a valid symbol fallback
        if (firstMatch && firstMatch.symbol) {
          console.log(`[API] Resolved "${symbol}" to "${firstMatch.symbol}"`);
          symbol = firstMatch.symbol;
        }
      }
    } catch (e) {
      console.log('[API] Search resolution failed, trying direct symbol usage.');
    }

    // Fetch quote and historical data
    const quote = await yf.quoteSummary(symbol, { modules: ['price', 'summaryDetail'] });
    console.log('[API] Quote fetched successfully');

    // Let's use a simpler daily history for the last 30 days for the graph
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);

    const historical = await yf.historical(symbol, {
      period1: thirtyDaysAgo.toISOString().split('T')[0],
      period2: today.toISOString().split('T')[0],
      interval: '1d'
    });
    console.log(`[API] Historical data fetched: ${historical.length} records`);

    res.json({
      symbol: symbol.toUpperCase(),
      price: quote.price ? quote.price.regularMarketPrice : 0,
      change: quote.price ? quote.price.regularMarketChange : 0,
      changePercent: quote.price ? quote.price.regularMarketChangePercent : 0,
      currency: quote.price ? quote.price.currency : 'USD',
      historical
    });
  } catch (error) {
    console.error('[API] Error fetching stock data:', error);
    res.status(500).json({ error: 'Failed to fetch stock data' });
  }
});

// Route: Analyzing Stock with AI
app.post('/api/analyze', async (req, res) => {
  try {
    const { symbol, price, change, historical } = req.body;
    console.log(`Analyzing ${symbol}...`);

    // Construct a prompt
    const prompt = `
      You are a financial analyst AI. Analyze the following stock data for ${symbol}:
      Current Price: ${price}
      Change: ${change}
      
      Historical Trend (Last 5 days close): ${historical ? historical.slice(-5).map(h => h.close).join(', ') : 'N/A'}

      Task:
      1. Predict whether the stock will Rise or Fall in the short term (Next 24-48 hours).
      2. Provide a specific Price Target (e.g. $150.50).
      3. Provide a confidence score (0-100%).
      4. Give a concise reasoning (max 2 sentences).
      5. Identify 3 potential "Shockwave" events.

      Output JSON format:
      {
        "prediction": "Rise" or "Fall",
        "priceTarget": number,
        "confidence": number,
        "reasoning": "string",
        "events": ["event1", "event2", "event3"]
      }
    `;

    let text = '';
    let usedProvider = 'None';

    // 1. Try Llama 3 via Groq (Priority)
    if (groq && !text) {
      try {
        console.log('Attempting analysis with Llama 3 (Groq)...');
        const chatCompletion = await groq.chat.completions.create({
          messages: [{ role: 'user', content: prompt }],
          model: 'llama3-70b-8192',
          response_format: { type: 'json_object' }
        });
        text = chatCompletion.choices[0]?.message?.content || '';
        usedProvider = 'Llama 3 (Groq)';
      } catch (e) {
        console.warn('Groq/Llama failed:', e.message);
      }
    }

    // 2. Try Gemini (Fallback)
    if (!text) {
      try {
        console.log('Attempting analysis with Gemini...');
        // Try flash model first
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        text = response.text();
        usedProvider = 'Gemini';
      } catch (modelError) {
        console.warn('Gemini 1.5 Flash failed:', modelError.message);
        // ... legacy gemini pro fallback logic if needed, or just let it fail to offline
      }
    }

    // Clean up markdown code blocks if AI adds them
    const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();

    try {
      const jsonResponse = JSON.parse(cleanText);
      console.log(`Analysis success via ${usedProvider}`);
      res.json(jsonResponse);
    } catch (e) {
      console.error('JSON Parsing Error:', e);
      // If we have text but it's not JSON, we can still use it in offline mode logic or just return error to trigger fallback
      throw new Error("Invalid JSON from AI");
    }


  } catch (error) {
    const errorMsg = `[${new Date().toISOString()}] CRITICAL AI ERROR: ${error.message}\n${error.stack}\n`;
    if (fs.existsSync('error.log')) fs.appendFileSync('error.log', errorMsg);

    console.error('CRITICAL AI ERROR:', error);

    // --- OFFLINE SIMULATION FALLBACK ---
    console.log('Activating Offline Simulation Mode due to AI failure...');

    // Determine trend from body (since const change might not be available if error unwound stack before declaration? 
    // Actually const is block scoped but req.body is available)
    const { price = 100, change = 0 } = req.body || {};

    const isPositive = change >= 0;
    const volatility = 0.02 + (Math.random() * 0.03); // 2-5% volatility
    const targetChange = price * volatility * (isPositive ? 1 : -1);
    const targetPrice = parseFloat((price + targetChange).toFixed(2));

    const mockResponse = {
      prediction: isPositive ? "Rise" : "Fall",
      priceTarget: targetPrice,
      confidence: 85 + Math.floor(Math.random() * 10), // 85-95%
      reasoning: `[OFFLINE MODE] Based on recent market momentum (${isPositive ? '+' : ''}${change} change), technical indicators suggest a ${isPositive ? 'bullish' : 'bearish'} continuation. Note: AI service is currently unreachable; this is a simulated analysis.`,
      events: [
        isPositive ? "Strong buying pressure detected" : "Profit taking wave incoming",
        "Sector volatility increasing",
        "Analyst consensus upgrade"
      ]
    };

    res.json(mockResponse);
  }
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
