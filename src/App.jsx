import React, { useState } from 'react';
import Scene from './Visuals/Scene';
import useStore from './Store/useStore';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchStockData, analyzeStockWithAI } from './Logic/api';
import { Search, BrainCircuit, TrendingUp, TrendingDown, Activity, AlertTriangle, Shield, Cpu, Zap, BarChart3, Loader2 } from 'lucide-react';

function App() {
  const [eventInput, setEventInput] = useState('');
  const [stockInput, setStockInput] = useState('');
  const [currentStock, setCurrentStock] = useState(null);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);

  const triggerEvent = useStore((state) => state.triggerEvent);
  const clearEvent = useStore((state) => state.clearEvent);
  const hoveredNode = useStore((state) => state.hoveredNode);
  const nodes = useStore((state) => state.nodes);
  const activeEvent = useStore((state) => state.activeEvent);

  const isStockInGraph = (inputSymbol) => {
    if (!inputSymbol) return false;
    const search = inputSymbol.toUpperCase();

    // Check if any node matches the symbol exactly or partially
    return Object.values(nodes).some(node => {
      const nodeSymbol = node.symbol ? node.symbol.toUpperCase() : '';
      const nodeName = node.name ? node.name.toUpperCase() : '';

      // Exact symbol match
      if (nodeSymbol === search) return true;

      // Name includes search or search includes name (e.g. "JPMorgan Chase" vs "JPMorgan")
      if (nodeName.includes(search) || search.includes(nodeName)) return true;

      return false;
    });
  };

  const handleStockSearch = async (e) => {
    e.preventDefault();
    if (!stockInput.trim()) return;

    setIsLoadingData(true);
    setError(null);
    setAnalysisError(null);
    setAiAnalysis(null);
    setCurrentStock(null);

    try {
      console.log(`Starting search for: "${stockInput}"`);
      // 0. Pre-check: If the user searches for a Name in our graph, use the Symbol from the graph
      // This solves issues like "Technology" -> "XLK", "Oil" -> "CL=F", "Exxon" -> "XOM"
      let searchSymbol = stockInput;
      const cleanInput = stockInput.trim().toUpperCase();

      const matchedNode = Object.values(nodes).find(node =>
        (node.name.toUpperCase() === cleanInput) ||
        (node.symbol && node.symbol.toUpperCase() === cleanInput) ||
        (node.name.toUpperCase().includes(cleanInput) && cleanInput.length > 3) // Partial match for name
      );

      if (matchedNode && matchedNode.symbol) {
        console.log(`Matched graph node: ${matchedNode.name} -> ${matchedNode.symbol}`);
        searchSymbol = matchedNode.symbol;
      }

      // 1. Fetch Stock Data
      console.log(`Fetching data for symbol: ${searchSymbol}`);
      const data = await fetchStockData(searchSymbol);
      console.log('Data fetched successfully:', data);
      setCurrentStock(data);

      // Trigger a graph event for the stock lookup
      // triggerEvent(`Searching impact of ${data.symbol}`); // REMOVED per user request

    } catch (err) {
      console.error('Search failed:', err);
      setError('Failed to fetch data. Please check the symbol and try again.');
    } finally {
      setIsLoadingData(false);
      setStockInput('');
    }
  };

  const handlePrediction = async () => {
    if (!currentStock) return;

    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const analysis = await analyzeStockWithAI(currentStock);
      setAiAnalysis(analysis);

      // Trigger graph event based on AI prediction
      if (analysis.events && analysis.events.length > 0) {
        triggerEvent(analysis.events[0]);
      }
    } catch (err) {
      console.error('Prediction failed:', err);
      setAnalysisError("Prediction failed. AI service may be busy.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (eventInput.trim()) {
      triggerEvent(eventInput);
      setEventInput('');
    }
  };

  const activeNode = hoveredNode ? nodes[hoveredNode] : null;
  const isAutoRotating = useStore((state) => state.isAutoRotating);
  const toggleAutoRotate = useStore((state) => state.toggleAutoRotate);
  const isAnalyzingEvent = useStore((state) => state.isAnalyzingEvent);
  const nodeInfoCache = useStore((state) => state.nodeInfoCache);
  const nodeInfoLoading = useStore((state) => state.nodeInfoLoading);
  const isWaveAnimating = useStore((state) => state.isWaveAnimating);
  const toggleWaveAnimation = useStore((state) => state.toggleWaveAnimation);

  // Removed stockInGraph restriction — all stocks can be predicted now

  return (
    <div className="full-screen-container">

      {/* 3D Scene Layer */}
      <div className="scene-layer">
        <Scene />
      </div>

      {/* UI Overlay Layer */}
      <div className="ui-layer">

        {/* Header */}
        <div className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 'bold', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(0, 243, 255, 0.8)' }}>
              Tesseract<span style={{ color: 'white' }}></span>
            </h1>
            <p style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '0.25rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Live Influence Graph • v0.9.1
            </p>
          </div>

          {/* Stock Search Bar */}
          <form onSubmit={handleStockSearch} style={{ display: 'flex', background: 'rgba(0,0,0,0.6)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', overflow: 'hidden' }}>
            <input
              type="text"
              value={stockInput}
              onChange={(e) => setStockInput(e.target.value)}
              placeholder="ANALYZE STOCK (e.g. AAPL)..."
              style={{ background: 'transparent', border: 'none', color: 'white', padding: '0.5rem 1rem', outline: 'none', minWidth: '250px', fontFamily: 'monospace' }}
            />
            <button type="submit" disabled={isLoadingData} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', cursor: 'pointer', padding: '0 1rem', color: 'white' }}>
              {isLoadingData ? <Activity className="animate-spin" size={16} /> : <Search size={16} />}
            </button>
          </form>

          <div style={{ background: 'rgba(0,0,0,0.4)', padding: '0.5rem 1rem', borderRadius: '9999px', fontSize: '0.75rem', fontFamily: 'monospace', border: '1px solid rgba(255,255,255,0.1)' }}>
            STATUS: ONLINE
          </div>
        </div>

        {/* AI Analysis Panel (Right Side) */}
        <AnimatePresence>
          {(currentStock || aiAnalysis || isAnalyzing) && (
            <motion.div
              initial={{ x: 300, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 300, opacity: 0 }}
              className="analysis-panel"
              style={{
                position: 'absolute',
                right: '2rem',
                bottom: '7.5rem', // Position above the controls (which are ~5.5rem from bottom)
                top: 'auto',
                width: '350px',
                background: 'rgba(5, 10, 20, 0.95)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(0, 243, 255, 0.3)',
                borderRadius: '12px',
                overflow: 'hidden',
                color: 'white',
                boxShadow: '0 0 30px rgba(0,0,0,0.6)',
                pointerEvents: 'auto',
                maxHeight: 'calc(100vh - 12rem)',
                overflowY: 'auto'
              }}
            >
              <button
                onClick={() => {
                  setCurrentStock(null);
                  setAiAnalysis(null);
                  setAnalysisError(null);
                }}
                style={{
                  position: 'absolute',
                  top: '1rem',
                  right: '1rem',
                  background: 'transparent',
                  border: 'none',
                  color: 'rgba(255, 255, 255, 0.5)',
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background 0.2s, color 0.2s',
                  zIndex: 20
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'white'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255, 255, 255, 0.5)'; }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>

              {currentStock && (
                <div style={{ padding: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <div>
                      <h2 style={{ fontSize: '2rem', fontWeight: 'bold', letterSpacing: '-0.02em' }}>{currentStock.symbol}</h2>
                      {currentStock.profile?.name && (
                        <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '2px' }}>{currentStock.profile.name}</div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>${currentStock.price?.toFixed(2)}</div>
                      <div style={{
                        color: currentStock.change >= 0 ? '#4ade80' : '#ef4444',
                        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px', fontSize: '0.9rem'
                      }}>
                        {currentStock.change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                        {currentStock.change > 0 ? '+' : ''}{currentStock.change?.toFixed(2)} ({currentStock.changePercent?.toFixed(2)}%)
                      </div>
                    </div>
                  </div>

                  {/* Company Profile Tags */}
                  {currentStock.profile && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.75rem', marginBottom: '0.5rem' }}>
                      {currentStock.profile.sector && (
                        <span style={{ fontSize: '0.65rem', padding: '3px 8px', borderRadius: '4px', background: 'rgba(0, 243, 255, 0.1)', border: '1px solid rgba(0, 243, 255, 0.2)', color: '#00f3ff' }}>
                          {currentStock.profile.sector}
                        </span>
                      )}
                      {currentStock.profile.industry && (
                        <span style={{ fontSize: '0.65rem', padding: '3px 8px', borderRadius: '4px', background: 'rgba(168, 85, 247, 0.1)', border: '1px solid rgba(168, 85, 247, 0.2)', color: '#a855f7' }}>
                          {currentStock.profile.industry}
                        </span>
                      )}
                      {currentStock.profile.marketCap && (
                        <span style={{ fontSize: '0.65rem', padding: '3px 8px', borderRadius: '4px', background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(255, 255, 255, 0.1)', color: '#d1d5db' }}>
                          MCap: ${(currentStock.profile.marketCap / 1e9).toFixed(1)}B
                        </span>
                      )}
                    </div>
                  )}

                  {/* Multi-timeframe Changes */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem', marginTop: '0.75rem' }}>
                    {[{ label: '1W', val: currentStock.weekChange }, { label: '1M', val: currentStock.monthChange }, { label: '3M', val: currentStock.quarterChange }].map(({ label, val }) => (
                      <div key={label} style={{ textAlign: 'center', padding: '0.4rem', background: 'rgba(255,255,255,0.03)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.06)' }}>
                        <div style={{ fontSize: '0.6rem', color: '#6b7280', textTransform: 'uppercase' }}>{label}</div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 'bold', fontFamily: 'monospace', color: val == null ? '#6b7280' : val >= 0 ? '#4ade80' : '#ef4444' }}>
                          {val != null ? `${val >= 0 ? '+' : ''}${val.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Predict Button */}
                  {!aiAnalysis && (
                    <div style={{ marginTop: '1rem' }}>
                      <button
                        onClick={handlePrediction}
                        disabled={isAnalyzing}
                        style={{
                          width: '100%',
                          background: isAnalyzing ? 'rgba(255,255,255,0.1)' : 'rgba(0, 243, 255, 0.2)',
                          border: '1px solid rgba(0, 243, 255, 0.5)',
                          color: isAnalyzing ? '#9ca3af' : '#00f3ff',
                          padding: '0.75rem',
                          borderRadius: '8px',
                          cursor: isAnalyzing ? 'wait' : 'pointer',
                          fontSize: '0.9rem',
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          display: 'flex',
                          justifyContent: 'center',
                          alignItems: 'center',
                          gap: '0.5rem',
                          transition: 'all 0.2s'
                        }}
                      >
                        {isAnalyzing ? <Activity className="animate-spin" size={18} /> : <BrainCircuit size={18} />}
                        {isAnalyzing ? 'Running Models...' : 'Predict with AI'}
                      </button>

                      {analysisError && (
                        <div style={{ marginTop: '0.5rem', color: '#ef4444', fontSize: '0.8rem', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                          <AlertTriangle size={12} />
                          {analysisError}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {aiAnalysis ? (
                <div style={{ padding: '1.5rem' }}>
                  {/* Provider Badge */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#00f3ff' }}>
                      <BrainCircuit size={18} />
                      <span style={{ fontSize: '0.8rem', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.1em' }}>AI Analysis</span>
                    </div>
                    {aiAnalysis.provider && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.6rem', padding: '3px 8px', borderRadius: '4px', background: 'rgba(168, 85, 247, 0.15)', border: '1px solid rgba(168, 85, 247, 0.3)', color: '#c084fc' }}>
                        <Cpu size={10} />
                        {aiAnalysis.provider}
                      </div>
                    )}
                  </div>

                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Prediction</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: aiAnalysis.prediction === 'Rise' ? '#4ade80' : '#ef4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {aiAnalysis.prediction?.toUpperCase()}
                      <span style={{ fontSize: '0.8rem', color: '#9ca3af', fontWeight: 'normal' }}>({aiAnalysis.confidence}% Confidence)</span>
                    </div>
                  </div>

                  {aiAnalysis.priceTarget && (
                    <div style={{ marginBottom: '1.5rem' }}>
                      <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Price Target ({aiAnalysis.timeframe || '1-5 days'})</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold', fontFamily: 'monospace' }}>
                        ${aiAnalysis.priceTarget}
                        <span style={{
                          fontSize: '0.9rem',
                          marginLeft: '0.5rem',
                          color: aiAnalysis.priceTarget > currentStock.price ? '#4ade80' : '#ef4444'
                        }}>
                          ({((aiAnalysis.priceTarget - currentStock.price) / currentStock.price * 100).toFixed(2)}%)
                        </span>
                      </div>
                    </div>
                  )}

                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Reasoning</div>
                    <p style={{ fontSize: '0.85rem', lineHeight: '1.6', color: '#d1d5db' }}>
                      {aiAnalysis.reasoning}
                    </p>
                  </div>

                  {/* Risk Assessment */}
                  {aiAnalysis.riskAssessment && (
                    <div style={{ marginBottom: '1.5rem', padding: '0.75rem', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
                        <Shield size={12} color="#fca5a5" />
                        <span style={{ fontSize: '0.7rem', color: '#fca5a5', textTransform: 'uppercase', fontWeight: 'bold' }}>Risk Assessment</span>
                      </div>
                      <p style={{ fontSize: '0.8rem', lineHeight: '1.5', color: '#d1d5db', margin: 0 }}>
                        {aiAnalysis.riskAssessment}
                      </p>
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Catalysts & Events</div>
                    <ul style={{ paddingLeft: '0', listStyle: 'none' }}>
                      {aiAnalysis.events?.map((event, idx) => (
                        <li key={idx} style={{
                          marginBottom: '0.5rem',
                          padding: '0.75rem',
                          background: 'rgba(255,255,255,0.05)',
                          borderRadius: '6px',
                          fontSize: '0.8rem',
                          display: 'flex',
                          alignItems: 'start',
                          gap: '0.5rem'
                        }}>
                          <AlertTriangle size={14} color="#fbbf24" style={{ marginTop: '2px', flexShrink: 0 }} />
                          {event}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (currentStock && isAnalyzing) ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#6b7280' }}>
                  <Activity className="animate-pulse" size={32} style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
                  Running Predictive Models...
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>

        {/* AI-Powered Event Analysis Sidebar (Left) */}
        <AnimatePresence>
          {activeEvent && (
            <motion.div
              initial={{ x: -300, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -300, opacity: 0 }}
              className="event-sidebar"
              style={{
                position: 'absolute',
                left: '2rem',
                top: '8rem',
                width: '340px',
                maxHeight: 'calc(100vh - 20rem)',
                overflowY: 'auto',
                background: 'rgba(5, 10, 20, 0.92)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(255, 50, 50, 0.3)',
                borderRadius: '12px',
                padding: '1.5rem',
                color: 'white',
                boxShadow: '0 0 30px rgba(255, 50, 50, 0.1), 0 0 60px rgba(0,0,0,0.5)',
                pointerEvents: 'auto'
              }}
            >
              {/* Header */}
              <div style={{
                fontSize: '0.7rem',
                color: '#ff3333',
                fontWeight: 'bold',
                textTransform: 'uppercase',
                marginBottom: '0.5rem',
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                letterSpacing: '0.1em'
              }}>
                <Zap size={12} />
                <span>Event Impact Analysis</span>
                {activeEvent.analysis?.provider && (
                  <span style={{ marginLeft: 'auto', color: '#6b7280', fontSize: '0.6rem', fontWeight: 'normal' }}>
                    via {activeEvent.analysis.provider}
                  </span>
                )}
              </div>

              <h3 style={{ fontSize: '1rem', fontWeight: 'bold', marginBottom: '0.75rem', lineHeight: '1.4', color: '#e5e7eb' }}>
                "{activeEvent.title}"
              </h3>

              {/* Loading state */}
              {isAnalyzingEvent && (
                <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                  <Loader2 size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem', color: '#ff6666', display: 'block' }} />
                  <div style={{ fontSize: '0.8rem', color: '#9ca3af' }}>Analyzing impact across portfolio...</div>
                  <div style={{ marginTop: '0.75rem', width: '100%', height: '2px', background: 'rgba(255,255,255,0.1)', borderRadius: '1px' }}>
                    <motion.div
                      style={{ height: '100%', background: 'linear-gradient(90deg, #ff3333, #ff6666)', borderRadius: '1px' }}
                      initial={{ width: 0 }}
                      animate={{ width: '100%' }}
                      transition={{ duration: 12 }}
                    />
                  </div>
                </div>
              )}

              {/* AI Analysis Results */}
              {!isAnalyzingEvent && activeEvent.analysis && (
                <>
                  {/* Summary */}
                  <div style={{
                    fontSize: '0.8rem',
                    color: '#d1d5db',
                    lineHeight: '1.6',
                    marginBottom: '1rem',
                    padding: '0.75rem',
                    background: 'rgba(255, 255, 255, 0.04)',
                    borderRadius: '8px',
                    borderLeft: '3px solid #ff6666'
                  }}>
                    {activeEvent.analysis.summary || activeEvent.description}
                  </div>

                  {/* Affected Stocks List */}
                  {activeEvent.analysis.affectedStocks && activeEvent.analysis.affectedStocks.length > 0 && (
                    <div style={{ marginBottom: '1rem' }}>
                      <div style={{
                        fontSize: '0.65rem',
                        color: '#9ca3af',
                        textTransform: 'uppercase',
                        marginBottom: '0.5rem',
                        letterSpacing: '0.1em',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem'
                      }}>
                        <BarChart3 size={10} />
                        Impact by Stock ({activeEvent.analysis.affectedStocks.length})
                      </div>

                      {activeEvent.analysis.affectedStocks.map((stock, idx) => {
                        const isRise = stock.direction === 'Rise';
                        const impactColor = isRise ? '#4ade80' : '#f87171';
                        const impactBg = isRise ? 'rgba(74, 222, 128, 0.1)' : 'rgba(248, 113, 113, 0.1)';
                        const impactBorder = isRise ? 'rgba(74, 222, 128, 0.2)' : 'rgba(248, 113, 113, 0.2)';

                        return (
                          <motion.div
                            key={stock.symbol}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.08 }}
                            style={{
                              padding: '0.6rem 0.75rem',
                              marginBottom: '0.4rem',
                              background: impactBg,
                              border: `1px solid ${impactBorder}`,
                              borderRadius: '8px',
                            }}
                          >
                            {/* Stock header row */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                {isRise ? <TrendingUp size={12} color={impactColor} /> : <TrendingDown size={12} color={impactColor} />}
                                <span style={{ fontWeight: 'bold', fontSize: '0.8rem' }}>{stock.symbol}</span>
                                <span style={{ fontSize: '0.7rem', color: '#9ca3af' }}>{stock.name}</span>
                              </div>
                              <span style={{
                                fontSize: '0.7rem',
                                fontWeight: 'bold',
                                color: impactColor,
                                padding: '0.15rem 0.4rem',
                                background: impactBg,
                                borderRadius: '4px',
                              }}>
                                {isRise ? '▲' : '▼'} {stock.impact}%
                              </span>
                            </div>

                            {/* Impact bar */}
                            <div style={{ width: '100%', height: '3px', background: 'rgba(255,255,255,0.08)', borderRadius: '2px', marginBottom: '0.3rem' }}>
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${Math.min(stock.impact, 100)}%` }}
                                transition={{ duration: 0.6, delay: idx * 0.1 }}
                                style={{ height: '100%', background: impactColor, borderRadius: '2px' }}
                              />
                            </div>

                            {/* Reason */}
                            <div style={{ fontSize: '0.7rem', color: '#9ca3af', lineHeight: '1.4' }}>
                              {stock.reason}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* No analysis fallback text */}
              {!isAnalyzingEvent && !activeEvent.analysis && (
                <p style={{ fontSize: '0.8rem', color: '#9ca3af', lineHeight: '1.6', marginBottom: '1rem' }}>
                  {activeEvent.description}
                </p>
              )}

              <button
                onClick={clearEvent}
                style={{
                  marginTop: '0.5rem',
                  width: '100%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#d1d5db',
                  padding: '0.6rem',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontWeight: 'bold',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  transition: 'all 0.2s'
                }}
                onMouseOver={(e) => { e.target.style.background = 'rgba(255, 255, 255, 0.15)'; e.target.style.color = 'white'; }}
                onMouseOut={(e) => { e.target.style.background = 'rgba(255, 255, 255, 0.08)'; e.target.style.color = '#d1d5db'; }}
              >
                ← Back to Monitor
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Enhanced Real-Time Info Card (Hover) */}
        <div style={{ pointerEvents: 'auto', display: 'flex', justifyContent: 'center' }}>
          {activeNode && (() => {
            const info = activeNode.symbol ? nodeInfoCache[activeNode.symbol] : null;
            const isLoading = activeNode.symbol ? nodeInfoLoading[activeNode.symbol] : false;
            const displayPrice = info?.price ?? activeNode.price;
            const displayChange = info?.change ?? 0;
            const displayChangePercent = info?.changePercent ?? 0;
            const isPositive = displayChange >= 0;

            const formatMCap = (v) => {
              if (!v) return 'N/A';
              if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
              if (v >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B';
              if (v >= 1e6) return '$' + (v / 1e6).toFixed(0) + 'M';
              return '$' + v.toLocaleString();
            };
            const formatVol = (v) => {
              if (!v) return 'N/A';
              if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
              if (v >= 1e3) return (v / 1e3).toFixed(0) + 'K';
              return v.toLocaleString();
            };

            return (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="info-card"
                style={{ minWidth: '280px' }}
              >
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <h2 style={{ fontSize: '1.1rem', fontWeight: 'bold', color: '#00f3ff', margin: 0 }}>{activeNode.name}</h2>
                  {activeNode.symbol && <span style={{ fontSize: '0.65rem', color: '#6b7280', background: 'rgba(255,255,255,0.06)', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>{activeNode.symbol}</span>}
                </div>

                {/* Price + Change */}
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '1.3rem', fontWeight: 'bold' }}>
                    {info?.currency === 'USD' ? '$' : (info?.currency || '$')}{displayPrice.toFixed(2)}
                  </span>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.85rem', color: isPositive ? '#4ade80' : '#f87171', fontWeight: 'bold' }}>
                    {isPositive ? '+' : ''}{displayChange.toFixed(2)} ({isPositive ? '+' : ''}{displayChangePercent.toFixed(2)}%)
                  </span>
                </div>

                {/* Loading indicator */}
                {isLoading && (
                  <div style={{ fontSize: '0.65rem', color: '#6b7280', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Loader2 size={10} className="animate-spin" /> Fetching live data...
                  </div>
                )}

                {/* Real-time data grid */}
                {info ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem 1rem', fontSize: '0.75rem' }}>
                    <div style={{ color: '#6b7280' }}>Market Cap</div>
                    <div style={{ textAlign: 'right', fontFamily: 'monospace', color: '#d1d5db' }}>{formatMCap(info.marketCap)}</div>

                    <div style={{ color: '#6b7280' }}>P/E Ratio</div>
                    <div style={{ textAlign: 'right', fontFamily: 'monospace', color: '#d1d5db' }}>{info.peRatio?.toFixed(1) || 'N/A'}</div>

                    <div style={{ color: '#6b7280' }}>Day Range</div>
                    <div style={{ textAlign: 'right', fontFamily: 'monospace', color: '#d1d5db' }}>
                      {info.dayLow?.toFixed(2) || '—'} – {info.dayHigh?.toFixed(2) || '—'}
                    </div>

                    <div style={{ color: '#6b7280' }}>52W Range</div>
                    <div style={{ textAlign: 'right', fontFamily: 'monospace', color: '#d1d5db' }}>
                      {info.fiftyTwoWeekLow?.toFixed(2) || '—'} – {info.fiftyTwoWeekHigh?.toFixed(2) || '—'}
                    </div>

                    <div style={{ color: '#6b7280' }}>Volume</div>
                    <div style={{ textAlign: 'right', fontFamily: 'monospace', color: '#d1d5db' }}>{formatVol(info.volume)}</div>

                    <div style={{ color: '#6b7280' }}>Avg Volume</div>
                    <div style={{ textAlign: 'right', fontFamily: 'monospace', color: '#d1d5db' }}>{formatVol(info.avgVolume)}</div>
                  </div>
                ) : (
                  /* Fallback when no real-time data */
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem 1rem', fontSize: '0.8rem' }}>
                    <div style={{ color: '#6b7280' }}>Sector</div>
                    <div style={{ textAlign: 'right', color: '#d1d5db' }}>{activeNode.sector}</div>

                    <div style={{ color: '#6b7280' }}>Type</div>
                    <div style={{ textAlign: 'right', color: '#d1d5db' }}>{activeNode.type}</div>

                    <div style={{ color: '#6b7280' }}>Volatility</div>
                    <div style={{ textAlign: 'right', color: activeNode.volatility > 0.1 ? '#ff3333' : '#4ade80' }}>
                      {(activeNode.volatility * 100).toFixed(1)}%
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })()}
        </div>

        {/* Event Input Box (Bottom Left) */}
        <div style={{
          position: 'absolute',
          bottom: '2rem',
          left: '2rem',
          width: '320px',
          pointerEvents: 'auto'
        }}>
          <div style={{
            background: 'rgba(5, 10, 20, 0.8)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '12px',
            padding: '1rem',
            boxShadow: '0 0 20px rgba(0,0,0,0.5)'
          }}>
            <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.05em' }}>
              Simulate Market Event
            </div>
            <form onSubmit={handleSubmit} style={{ position: 'relative', display: 'flex' }}>
              <input
                type="text"
                value={eventInput}
                onChange={(e) => setEventInput(e.target.value)}
                placeholder="e.g. 'Oil supply shock'..."
                style={{
                  width: '100%',
                  background: 'rgba(0, 0, 0, 0.4)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  borderRadius: '8px',
                  padding: '0.75rem 1rem',
                  paddingRight: '3.5rem',
                  fontSize: '0.9rem',
                  color: 'white',
                  outline: 'none',
                  fontFamily: 'Inter, sans-serif'
                }}
              />
              <button
                type="submit"
                style={{
                  position: 'absolute',
                  right: '4px',
                  top: '4px',
                  bottom: '4px',
                  background: 'rgba(0, 243, 255, 0.2)',
                  border: '1px solid rgba(0, 243, 255, 0.3)',
                  color: '#00f3ff',
                  borderRadius: '6px',
                  padding: '0 0.75rem',
                  fontSize: '0.7rem',
                  fontWeight: 'bold',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Run
              </button>
            </form>
          </div>
        </div>

        {/* View Controls (Bottom Right) */}
        <div style={{
          position: 'absolute',
          bottom: '2rem',
          right: '2rem',
          display: 'flex',
          gap: '0.75rem',
          pointerEvents: 'auto'
        }}>
          <button
            onClick={toggleAutoRotate}
            style={{
              background: isAutoRotating ? 'rgba(0, 243, 255, 0.2)' : 'rgba(5, 10, 20, 0.8)',
              backdropFilter: 'blur(12px)',
              border: isAutoRotating ? '1px solid rgba(0, 243, 255, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)',
              color: isAutoRotating ? '#00f3ff' : 'white',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              textTransform: 'uppercase',
              minWidth: '100px',
              transition: 'all 0.2s'
            }}
          >
            {isAutoRotating ? 'Stop Rotation' : 'Auto Rotate'}
          </button>

          <button
            onClick={toggleWaveAnimation}
            style={{
              background: isWaveAnimating ? 'rgba(168, 85, 247, 0.2)' : 'rgba(5, 10, 20, 0.8)',
              backdropFilter: 'blur(12px)',
              border: isWaveAnimating ? '1px solid rgba(168, 85, 247, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)',
              color: isWaveAnimating ? '#a855f7' : 'white',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              textTransform: 'uppercase',
              minWidth: '100px',
              transition: 'all 0.2s'
            }}
          >
            {isWaveAnimating ? 'Freeze Waves' : 'Animate Waves'}
          </button>
        </div>

      </div>
    </div>
  );
}


export default App;
