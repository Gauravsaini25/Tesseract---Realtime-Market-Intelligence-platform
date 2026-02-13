import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import YahooFinance from 'yahoo-finance2';
import { GoogleGenerativeAI } from '@google/generative-ai';
import Groq from 'groq-sdk';
import fs from 'fs';

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ── Initialize AI Providers ──────────────────────────────────────────
const groq = process.env.GROQ_API_KEY
  ? new Groq({ apiKey: process.env.GROQ_API_KEY })
  : null;

const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

// ── Initialize Yahoo Finance (v3 requires constructor) ───────────────
const yf = new YahooFinance();

// ── Helper: Compute technical summary from historical data ───────────
function computeTechnicalSummary(historical) {
  if (!historical || historical.length < 2) {
    return { sma7: null, sma20: null, volatility: null, support: null, resistance: null, avgVolume: null };
  }

  const closes = historical.map(d => d.close).filter(Boolean);
  const volumes = historical.map(d => d.volume).filter(Boolean);

  // Simple Moving Averages
  const sma = (arr, period) => {
    if (arr.length < period) return null;
    const slice = arr.slice(-period);
    return +(slice.reduce((a, b) => a + b, 0) / period).toFixed(2);
  };

  // Daily returns for volatility
  const returns = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / returns.length;
  const dailyVolatility = Math.sqrt(variance);

  // Support & Resistance (min/max of last 30 closes)
  const recent = closes.slice(-30);

  return {
    sma7: sma(closes, 7),
    sma20: sma(closes, 20),
    volatility: +(dailyVolatility * 100).toFixed(2), // as percentage
    support: +Math.min(...recent).toFixed(2),
    resistance: +Math.max(...recent).toFixed(2),
    avgVolume: volumes.length > 0 ? Math.round(volumes.reduce((a, b) => a + b, 0) / volumes.length) : null,
  };
}

// ── Helper: Build rich analysis prompt for LLM ──────────────────────
function buildAnalysisPrompt(data) {
  const {
    symbol, price, change, changePercent, currency,
    profile, metrics, weekHistory, monthHistory, quarterHistory
  } = data;

  // Format history into readable text
  const formatHistory = (hist, label) => {
    if (!hist || hist.length === 0) return `${label}: No data available`;
    const entries = hist.slice(-10).map(d =>
      `  ${d.date ? new Date(d.date).toLocaleDateString() : 'N/A'}: Open=${d.open?.toFixed(2)} High=${d.high?.toFixed(2)} Low=${d.low?.toFixed(2)} Close=${d.close?.toFixed(2)} Vol=${d.volume?.toLocaleString()}`
    ).join('\n');
    return `${label} (last ${Math.min(hist.length, 10)} entries):\n${entries}`;
  };

  // Compute change summaries
  const weekCloses = weekHistory?.map(d => d.close).filter(Boolean) || [];
  const monthCloses = monthHistory?.map(d => d.close).filter(Boolean) || [];
  const quarterCloses = quarterHistory?.map(d => d.close).filter(Boolean) || [];

  const pctChange = (arr) => {
    if (arr.length < 2) return 'N/A';
    return (((arr[arr.length - 1] - arr[0]) / arr[0]) * 100).toFixed(2) + '%';
  };

  return `You are a senior financial analyst AI with expertise in technical analysis, fundamental analysis, and market sentiment. Analyze the following comprehensive stock data for ${symbol} and provide a detailed prediction.

═══════════════════════════════════════════
COMPANY PROFILE
═══════════════════════════════════════════
Symbol: ${symbol}
Sector: ${profile?.sector || 'Unknown'}
Industry: ${profile?.industry || 'Unknown'}
Market Cap: ${profile?.marketCap ? '$' + (profile.marketCap / 1e9).toFixed(2) + 'B' : 'Unknown'}
P/E Ratio: ${profile?.peRatio || 'N/A'}
52-Week High: ${profile?.fiftyTwoWeekHigh || 'N/A'}
52-Week Low: ${profile?.fiftyTwoWeekLow || 'N/A'}
Dividend Yield: ${profile?.dividendYield ? (profile.dividendYield * 100).toFixed(2) + '%' : 'N/A'}
Beta: ${profile?.beta || 'N/A'}

═══════════════════════════════════════════
CURRENT PRICE ACTION
═══════════════════════════════════════════
Current Price: ${currency} ${price}
Daily Change: ${change >= 0 ? '+' : ''}${change?.toFixed(2)} (${changePercent >= 0 ? '+' : ''}${changePercent?.toFixed(2)}%)
Weekly Change: ${pctChange(weekCloses)}
Monthly Change: ${pctChange(monthCloses)}
90-Day Change: ${pctChange(quarterCloses)}

═══════════════════════════════════════════
TECHNICAL INDICATORS
═══════════════════════════════════════════
7-Day SMA: ${metrics?.sma7 || 'N/A'}
20-Day SMA: ${metrics?.sma20 || 'N/A'}
Daily Volatility: ${metrics?.volatility ? metrics.volatility + '%' : 'N/A'}
Support Level: ${metrics?.support || 'N/A'}
Resistance Level: ${metrics?.resistance || 'N/A'}
Avg Volume: ${metrics?.avgVolume?.toLocaleString() || 'N/A'}

═══════════════════════════════════════════
HISTORICAL DATA
═══════════════════════════════════════════
${formatHistory(weekHistory, '📅 LAST 7 DAYS (Daily)')}

${formatHistory(monthHistory, '📅 LAST 30 DAYS (Daily)')}

${formatHistory(quarterHistory, '📅 LAST 90 DAYS (Weekly)')}

═══════════════════════════════════════════
ANALYSIS TASK
═══════════════════════════════════════════
Based on ALL the data above, provide:

1. **Prediction**: Will the stock "Rise" or "Fall" in the short term (next 1-5 trading days)?
2. **Price Target**: A specific target price (e.g., $152.30)
3. **Confidence**: A score from 0-100 reflecting your conviction
4. **Reasoning**: A detailed 3-4 sentence analysis citing specific data points (SMA crossovers, volume trends, support/resistance levels, sector momentum)
5. **Risk Assessment**: Brief statement about downside risk
6. **Key Events**: 3 potential market events or catalysts that could impact this stock

You MUST respond ONLY with valid JSON in this exact format (no markdown, no code blocks):
{
  "prediction": "Rise" or "Fall",
  "priceTarget": number,
  "confidence": number,
  "reasoning": "string with detailed analysis",
  "riskAssessment": "string",
  "events": ["event1", "event2", "event3"],
  "timeframe": "1-5 trading days",
  "provider": "Groq/Llama"
}`;
}

// ══════════════════════════════════════════════════════════════════════
// ROUTE: Search / Autocomplete stocks
// ══════════════════════════════════════════════════════════════════════
app.get('/api/search/:query', async (req, res) => {
  try {
    const { query } = req.params;
    console.log(`[SEARCH] Searching for: "${query}"`);
    const result = await yf.search(query, { quotesCount: 8, newsCount: 0 });
    const quotes = (result.quotes || [])
      .filter(q => q.symbol && q.shortname)
      .map(q => ({
        symbol: q.symbol,
        name: q.shortname || q.longname || q.symbol,
        exchange: q.exchange || '',
        type: q.quoteType || '',
      }));
    res.json({ results: quotes });
  } catch (error) {
    console.error('[SEARCH] Error:', error.message);
    res.json({ results: [] });
  }
});

// ══════════════════════════════════════════════════════════════════════
// ROUTE: Get Comprehensive Stock Data
// ══════════════════════════════════════════════════════════════════════
app.get('/api/stock/:symbol', async (req, res) => {
  try {
    let { symbol } = req.params;
    console.log(`[STOCK] Fetching comprehensive data for: ${symbol}`);

    // 1. Resolve symbol if user entered a name
    try {
      const searchResult = await yf.search(symbol, { quotesCount: 5 });
      if (searchResult.quotes && searchResult.quotes.length > 0) {
        const match = searchResult.quotes.find(q => q.symbol) || searchResult.quotes[0];
        if (match && match.symbol) {
          console.log(`[STOCK] Resolved "${symbol}" → "${match.symbol}"`);
          symbol = match.symbol;
        }
      }
    } catch (e) {
      console.log('[STOCK] Search resolution skipped:', e.message);
    }

    // 2. Fetch quote summary with multiple modules
    let quoteSummary;
    try {
      quoteSummary = await yf.quoteSummary(symbol, {
        modules: ['price', 'summaryDetail', 'summaryProfile', 'financialData', 'recommendationTrend']
      });
    } catch (e) {
      console.warn('[STOCK] Full quoteSummary failed, trying minimal:', e.message);
      quoteSummary = await yf.quoteSummary(symbol, {
        modules: ['price', 'summaryDetail']
      });
    }

    const priceData = quoteSummary.price || {};
    const summaryDetail = quoteSummary.summaryDetail || {};
    const summaryProfile = quoteSummary.summaryProfile || {};
    const financialData = quoteSummary.financialData || {};

    // 3. Fetch historical data — 3 timeframes
    const today = new Date();

    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 7);

    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);

    const ninetyDaysAgo = new Date(today);
    ninetyDaysAgo.setDate(today.getDate() - 90);

    // Parallel fetch all 3 timeframes
    const [weekHistory, monthHistory, quarterHistory] = await Promise.all([
      yf.historical(symbol, {
        period1: sevenDaysAgo.toISOString().split('T')[0],
        period2: today.toISOString().split('T')[0],
        interval: '1d'
      }).catch(() => []),
      yf.historical(symbol, {
        period1: thirtyDaysAgo.toISOString().split('T')[0],
        period2: today.toISOString().split('T')[0],
        interval: '1d'
      }).catch(() => []),
      yf.historical(symbol, {
        period1: ninetyDaysAgo.toISOString().split('T')[0],
        period2: today.toISOString().split('T')[0],
        interval: '1wk'
      }).catch(() => []),
    ]);

    console.log(`[STOCK] History fetched — Week: ${weekHistory.length}, Month: ${monthHistory.length}, Quarter: ${quarterHistory.length}`);

    // 4. Compute technical metrics from monthly data
    const metrics = computeTechnicalSummary(monthHistory);

    // 5. Build company profile
    const profile = {
      name: priceData.longName || priceData.shortName || symbol,
      sector: summaryProfile.sector || null,
      industry: summaryProfile.industry || null,
      website: summaryProfile.website || null,
      description: summaryProfile.longBusinessSummary
        ? summaryProfile.longBusinessSummary.slice(0, 300) + '...'
        : null,
      marketCap: priceData.marketCap || null,
      peRatio: summaryDetail.trailingPE || null,
      forwardPE: summaryDetail.forwardPE || null,
      fiftyTwoWeekHigh: summaryDetail.fiftyTwoWeekHigh || null,
      fiftyTwoWeekLow: summaryDetail.fiftyTwoWeekLow || null,
      dividendYield: summaryDetail.dividendYield || null,
      beta: summaryDetail.beta || null,
      targetMeanPrice: financialData.targetMeanPrice || null,
      recommendationKey: financialData.recommendationKey || null,
    };

    // 6. Compute period changes
    const computeChange = (hist) => {
      if (!hist || hist.length < 2) return null;
      const first = hist[0]?.close;
      const last = hist[hist.length - 1]?.close;
      if (!first || !last) return null;
      return +((last - first) / first * 100).toFixed(2);
    };

    const response = {
      symbol: symbol.toUpperCase(),
      price: priceData.regularMarketPrice || 0,
      change: priceData.regularMarketChange || 0,
      changePercent: priceData.regularMarketChangePercent
        ? +(priceData.regularMarketChangePercent * 100).toFixed(2)
        : 0,
      currency: priceData.currency || 'USD',
      profile,
      metrics,
      weekChange: computeChange(weekHistory),
      monthChange: computeChange(monthHistory),
      quarterChange: computeChange(quarterHistory),
      weekHistory,
      monthHistory,
      quarterHistory,
      // Keep backward compatibility — 'historical' used by frontend chart
      historical: monthHistory,
    };

    console.log(`[STOCK] ✅ Response ready for ${symbol}: $${response.price}`);
    res.json(response);

  } catch (error) {
    console.error('[STOCK] ❌ Error:', error.message);
    res.status(500).json({ error: `Failed to fetch data for ${req.params.symbol}: ${error.message}` });
  }
});

// ══════════════════════════════════════════════════════════════════════
// ROUTE: AI-Powered Stock Analysis
// ══════════════════════════════════════════════════════════════════════
app.post('/api/analyze', async (req, res) => {
  try {
    const stockData = req.body;
    console.log(`[ANALYZE] Starting AI analysis for ${stockData.symbol}...`);

    // Build the comprehensive prompt
    const prompt = buildAnalysisPrompt(stockData);

    let text = '';
    let usedProvider = 'None';

    // ── 1. Try Groq (Primary) ──
    if (groq && !text) {
      try {
        console.log('[ANALYZE] Attempting Groq (llama-3.3-70b-versatile)...');
        const chatCompletion = await groq.chat.completions.create({
          messages: [
            {
              role: 'system',
              content: 'You are a senior financial analyst. Always respond with valid JSON only. No markdown, no explanation outside JSON.'
            },
            { role: 'user', content: prompt }
          ],
          model: 'llama-3.3-70b-versatile',
          temperature: 0.3,
          max_tokens: 1024,
          response_format: { type: 'json_object' }
        });
        text = chatCompletion.choices[0]?.message?.content || '';
        usedProvider = 'Groq (Llama 3.3 70B)';
        console.log(`[ANALYZE] ✅ Groq response received (${text.length} chars)`);
      } catch (e) {
        console.warn('[ANALYZE] ⚠️ Groq failed:', e.message);
      }
    }

    // ── 2. Try Gemini (Fallback) ──
    if (!text && genAI) {
      try {
        console.log('[ANALYZE] Attempting Gemini fallback...');
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        text = response.text();
        usedProvider = 'Gemini 1.5 Flash';
        console.log(`[ANALYZE] ✅ Gemini response received (${text.length} chars)`);
      } catch (e) {
        console.warn('[ANALYZE] ⚠️ Gemini failed:', e.message);
      }
    }

    // ── 3. Parse the response ──
    if (text) {
      // Clean up any markdown code fences
      const cleanText = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();

      try {
        const jsonResponse = JSON.parse(cleanText);
        jsonResponse.provider = usedProvider;
        console.log(`[ANALYZE] ✅ Analysis complete via ${usedProvider}`);
        return res.json(jsonResponse);
      } catch (parseErr) {
        console.error('[ANALYZE] JSON parse error:', parseErr.message);
        console.error('[ANALYZE] Raw text:', cleanText.slice(0, 200));
      }
    }

    // ── 4. Offline Simulation Fallback ──
    console.log('[ANALYZE] ⚠️ All AI providers failed — activating offline simulation...');

    const { price = 100, change = 0 } = stockData;
    const isPositive = change >= 0;
    const volatility = 0.02 + (Math.random() * 0.03);
    const targetChange = price * volatility * (isPositive ? 1 : -1);
    const targetPrice = parseFloat((price + targetChange).toFixed(2));

    res.json({
      prediction: isPositive ? 'Rise' : 'Fall',
      priceTarget: targetPrice,
      confidence: 55 + Math.floor(Math.random() * 15),
      reasoning: `[OFFLINE MODE] AI services are currently unavailable. Based on recent momentum (${isPositive ? '+' : ''}${change?.toFixed(2)} daily change), basic technical analysis suggests a ${isPositive ? 'bullish' : 'bearish'} short-term outlook. This is a simulated analysis — treat with caution.`,
      riskAssessment: 'This is a simulated prediction and should not be used for trading decisions.',
      events: [
        isPositive ? 'Buying momentum detected' : 'Selling pressure observed',
        'Sector rotation possible',
        'Earnings season approaching',
      ],
      timeframe: '1-5 trading days',
      provider: 'Offline Simulation',
    });

  } catch (error) {
    const errorMsg = `[${new Date().toISOString()}] ANALYZE ERROR: ${error.message}\n${error.stack}\n`;
    fs.appendFileSync('error.log', errorMsg);
    console.error('[ANALYZE] ❌ Critical error:', error.message);
    res.status(500).json({ error: 'Analysis failed: ' + error.message });
  }
});

// ══════════════════════════════════════════════════════════════════════
// ROUTE: AI-Powered Event Impact Analysis
// ══════════════════════════════════════════════════════════════════════
app.post('/api/analyze-event', async (req, res) => {
  try {
    const { event, stocks } = req.body;
    console.log(`[EVENT] Analyzing event: "${event}" across ${stocks?.length || 0} stocks`);

    if (!event || !stocks || stocks.length === 0) {
      return res.status(400).json({ error: 'Event text and stocks array required' });
    }

    // 1. Fetch real-time quotes for all graph stocks in parallel
    console.log('[EVENT] Fetching real-time quotes for graph stocks...');
    const quotePromises = stocks.map(async (s) => {
      try {
        const quote = await yf.quote(s.symbol);
        return {
          symbol: s.symbol,
          name: s.name || quote.shortName || s.symbol,
          sector: s.sector || 'Unknown',
          type: s.type || 'COMPANY',
          currentPrice: quote.regularMarketPrice || 0,
          change: quote.regularMarketChange || 0,
          changePercent: quote.regularMarketChangePercent ? +(quote.regularMarketChangePercent * 100).toFixed(2) : 0,
          marketCap: quote.marketCap || null,
          volume: quote.regularMarketVolume || null,
        };
      } catch (e) {
        console.warn(`[EVENT] Quote failed for ${s.symbol}:`, e.message);
        return {
          symbol: s.symbol,
          name: s.name || s.symbol,
          sector: s.sector || 'Unknown',
          type: s.type || 'COMPANY',
          currentPrice: 0,
          change: 0,
          changePercent: 0,
          marketCap: null,
          volume: null,
        };
      }
    });

    const stocksWithData = await Promise.all(quotePromises);
    console.log(`[EVENT] Got quotes for ${stocksWithData.length} stocks`);

    // 2. Build comprehensive event analysis prompt
    const stockList = stocksWithData.map(s =>
      `- ${s.symbol} (${s.name}) | Sector: ${s.sector} | Type: ${s.type} | Price: $${s.currentPrice} | Change: ${s.changePercent >= 0 ? '+' : ''}${s.changePercent}% | MCap: ${s.marketCap ? '$' + (s.marketCap / 1e9).toFixed(1) + 'B' : 'N/A'}`
    ).join('\n');

    const prompt = `You are a senior financial analyst and geopolitical risk expert. A real-world event has occurred and you must analyze its impact on a portfolio of stocks.

═══════════════════════════════════════════
EVENT
═══════════════════════════════════════════
"${event}"

═══════════════════════════════════════════
PORTFOLIO STOCKS (with real-time data)
═══════════════════════════════════════════
${stockList}

═══════════════════════════════════════════
ANALYSIS TASK
═══════════════════════════════════════════
1. Analyze how this event would impact EACH stock in the portfolio.
2. For EACH stock, determine:
   - Whether it will Rise or Fall due to this event
   - The estimated impact magnitude (0 to 100, where 100 = massive impact)
   - A specific, concise reason WHY this stock is affected (1-2 sentences)
3. Provide an overall market summary of the event's impact (2-3 sentences).
4. Rate stocks from most-affected to least-affected.

IMPORTANT: You must analyze ALL stocks listed above. Even if a stock seems unaffected, include it with a low impact score and explain why.

You MUST respond ONLY with valid JSON in this exact format (no markdown, no code blocks):
{
  "summary": "Overall event impact summary (2-3 sentences)",
  "affectedStocks": [
    {
      "symbol": "STOCK_SYMBOL",
      "name": "Company Name",
      "direction": "Rise" or "Fall",
      "impact": number (0-100),
      "reason": "Specific reason for this stock"
    }
  ]
}

Sort affectedStocks by impact descending (most affected first).`;

    // 3. Send to LLM
    let text = '';
    let usedProvider = 'None';

    // Try Groq first
    if (groq) {
      try {
        console.log('[EVENT] Attempting Groq analysis...');
        const chatCompletion = await groq.chat.completions.create({
          messages: [
            {
              role: 'system',
              content: 'You are a senior financial analyst. Respond with valid JSON only. No markdown, no explanations outside JSON.'
            },
            { role: 'user', content: prompt }
          ],
          model: 'llama-3.3-70b-versatile',
          temperature: 0.3,
          max_tokens: 2048,
          response_format: { type: 'json_object' }
        });
        text = chatCompletion.choices[0]?.message?.content || '';
        usedProvider = 'Groq (Llama 3.3 70B)';
        console.log(`[EVENT] ✅ Groq response (${text.length} chars)`);
      } catch (e) {
        console.warn('[EVENT] ⚠️ Groq failed:', e.message);
      }
    }

    // Gemini fallback
    if (!text && genAI) {
      try {
        console.log('[EVENT] Attempting Gemini fallback...');
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        text = response.text();
        usedProvider = 'Gemini 1.5 Flash';
        console.log(`[EVENT] ✅ Gemini response (${text.length} chars)`);
      } catch (e) {
        console.warn('[EVENT] ⚠️ Gemini failed:', e.message);
      }
    }

    // Parse response
    if (text) {
      const cleanText = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      try {
        const jsonResponse = JSON.parse(cleanText);
        jsonResponse.provider = usedProvider;
        console.log(`[EVENT] ✅ Analysis complete — ${jsonResponse.affectedStocks?.length || 0} stocks analyzed via ${usedProvider}`);
        return res.json(jsonResponse);
      } catch (parseErr) {
        console.error('[EVENT] JSON parse error:', parseErr.message);
      }
    }

    // Offline fallback
    console.log('[EVENT] ⚠️ AI failed — using offline simulation');
    const eventLower = event.toLowerCase();
    const fallbackAffected = stocksWithData.map(s => {
      // Basic heuristic: match sector keywords to event
      let impact = 10 + Math.floor(Math.random() * 20);
      let direction = 'Rise';
      if (eventLower.includes('crash') || eventLower.includes('recession') || eventLower.includes('war')) {
        direction = 'Fall';
        impact = 30 + Math.floor(Math.random() * 40);
      }
      if (eventLower.includes(s.sector.toLowerCase()) || eventLower.includes(s.name.toLowerCase())) {
        impact = Math.min(100, impact + 40);
      }
      return {
        symbol: s.symbol,
        name: s.name,
        direction,
        impact,
        reason: `[OFFLINE] Simulated impact based on sector proximity to event keywords.`,
      };
    }).sort((a, b) => b.impact - a.impact);

    res.json({
      summary: `[OFFLINE MODE] AI services unavailable. Simulated analysis of "${event}" impact across ${stocksWithData.length} portfolio stocks.`,
      affectedStocks: fallbackAffected,
      provider: 'Offline Simulation',
    });

  } catch (error) {
    console.error('[EVENT] ❌ Critical error:', error.message);
    res.status(500).json({ error: 'Event analysis failed: ' + error.message });
  }
});

// ══════════════════════════════════════════════════════════════════════
// ROUTE: Lightweight Node Info (for hover)
// ══════════════════════════════════════════════════════════════════════
app.get('/api/node-info/:symbol', async (req, res) => {
  try {
    const { symbol } = req.params;
    console.log(`[NODE-INFO] Fetching info for: ${symbol}`);

    const quote = await yf.quote(symbol);

    const info = {
      symbol: quote.symbol || symbol,
      name: quote.shortName || quote.longName || symbol,
      price: quote.regularMarketPrice || 0,
      change: quote.regularMarketChange || 0,
      changePercent: quote.regularMarketChangePercent
        ? +(quote.regularMarketChangePercent * 100).toFixed(2)
        : 0,
      dayHigh: quote.regularMarketDayHigh || null,
      dayLow: quote.regularMarketDayLow || null,
      volume: quote.regularMarketVolume || null,
      avgVolume: quote.averageDailyVolume3Month || null,
      marketCap: quote.marketCap || null,
      peRatio: quote.trailingPE || null,
      fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh || null,
      fiftyTwoWeekLow: quote.fiftyTwoWeekLow || null,
      currency: quote.currency || 'USD',
    };

    console.log(`[NODE-INFO] ✅ ${symbol}: $${info.price}`);
    res.json(info);

  } catch (error) {
    console.error(`[NODE-INFO] ❌ ${req.params.symbol}:`, error.message);
    res.status(500).json({ error: `Failed to fetch info for ${req.params.symbol}` });
  }
});

// ══════════════════════════════════════════════════════════════════════
// START SERVER
// ══════════════════════════════════════════════════════════════════════
app.listen(port, () => {
  console.log(`\n══════════════════════════════════════════`);
  console.log(`  🚀 Server running on port ${port}`);
  console.log(`  📊 Stock API:    http://localhost:${port}/api/stock/:symbol`);
  console.log(`  🔍 Search API:   http://localhost:${port}/api/search/:query`);
  console.log(`  🧠 Analyze API:  http://localhost:${port}/api/analyze`);
  console.log(`  💥 Event API:    http://localhost:${port}/api/analyze-event`);
  console.log(`  📌 Node Info:    http://localhost:${port}/api/node-info/:symbol`);
  console.log(`  🤖 Groq:         ${groq ? '✅ Connected' : '❌ No API key'}`);
  console.log(`  🌟 Gemini:       ${genAI ? '✅ Connected' : '❌ No API key'}`);
  console.log(`══════════════════════════════════════════\n`);
});

