import React, { useState } from 'react';
import Scene from './Visuals/Scene';
import useStore from './Store/useStore';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchStockData, analyzeStockWithAI } from './Logic/api';
import { Search, BrainCircuit, TrendingUp, TrendingDown, Activity, AlertTriangle, Lock } from 'lucide-react';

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
  const isWaveAnimating = useStore((state) => state.isWaveAnimating);
  const toggleWaveAnimation = useStore((state) => state.toggleWaveAnimation);

  const stockInGraph = currentStock ? isStockInGraph(currentStock.symbol) : false;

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
                    <h2 style={{ fontSize: '2rem', fontWeight: 'bold', letterSpacing: '-0.02em' }}>{currentStock.symbol}</h2>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>${currentStock.price.toFixed(2)}</div>
                      <div style={{
                        color: currentStock.change >= 0 ? '#4ade80' : '#ef4444',
                        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px', fontSize: '0.9rem'
                      }}>
                        {currentStock.change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                        {currentStock.change > 0 ? '+' : ''}{currentStock.change.toFixed(2)} ({currentStock.changePercent.toFixed(2)}%)
                      </div>
                    </div>
                  </div>

                  {/* Predict Button Area */}
                  {!aiAnalysis && (
                    <div style={{ marginTop: '1.5rem' }}>
                      {stockInGraph ? (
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
                          {isAnalyzing ? 'Running Models...' : 'Predict Future'}
                        </button>
                      ) : (
                        <div style={{
                          padding: '0.75rem',
                          background: 'rgba(255, 50, 50, 0.1)',
                          border: '1px solid rgba(255, 50, 50, 0.3)',
                          borderRadius: '8px',
                          color: '#fca5a5',
                          fontSize: '0.8rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem'
                        }}>
                          <Lock size={16} />
                          Prediction Unavailable (Not in Graph)
                        </div>
                      )}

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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: '#00f3ff' }}>
                    <BrainCircuit size={18} />
                    <span style={{ fontSize: '0.8rem', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.1em' }}>AI Analysis</span>
                  </div>

                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Prediction</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: aiAnalysis.prediction === 'Rise' ? '#4ade80' : '#ef4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {aiAnalysis.prediction.toUpperCase()}
                      <span style={{ fontSize: '0.8rem', color: '#9ca3af', fontWeight: 'normal' }}>({aiAnalysis.confidence}% Confidence)</span>
                    </div>
                  </div>

                  {aiAnalysis.priceTarget && (
                    <div style={{ marginBottom: '1.5rem' }}>
                      <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Price Target (48h)</div>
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
                    <p style={{ fontSize: '0.9rem', lineHeight: '1.6', color: '#d1d5db' }}>
                      {aiAnalysis.reasoning}
                    </p>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#9ca3af', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Impact Events</div>
                    <ul style={{ paddingLeft: '0', listStyle: 'none' }}>
                      {aiAnalysis.events.map((event, idx) => (
                        <li key={idx} style={{
                          marginBottom: '0.5rem',
                          padding: '0.75rem',
                          background: 'rgba(255,255,255,0.05)',
                          borderRadius: '6px',
                          fontSize: '0.85rem',
                          display: 'flex',
                          alignItems: 'start',
                          gap: '0.5rem'
                        }}>
                          <AlertTriangle size={14} color="#fbbf24" style={{ marginTop: '2px' }} />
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

        {/* Existing Event Sidebar (Left) */}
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
                width: '280px',
                background: 'rgba(5, 10, 20, 0.9)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255, 50, 50, 0.3)',
                borderRadius: '12px',
                padding: '1.5rem',
                color: 'white',
                boxShadow: '0 0 20px rgba(0,0,0,0.5)',
                pointerEvents: 'auto'
              }}
            >
              <div style={{
                fontSize: '0.75rem',
                color: '#ff3333',
                fontWeight: 'bold',
                textTransform: 'uppercase',
                marginBottom: '0.5rem',
                display: 'flex', alignItems: 'center', gap: '0.5rem'
              }}>
                <div style={{ width: 8, height: 8, background: '#ff3333', borderRadius: '50%' }} className="pulse-dot"></div>
                Event Detected
              </div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 'bold', marginBottom: '1rem', lineHeight: '1.4' }}>
                "{activeEvent.title}"
              </h3>
              <p style={{ fontSize: '0.875rem', color: '#d1d5db', lineHeight: '1.6', marginBottom: '1.5rem' }}>
                {activeEvent.description}
              </p>

              <div style={{ fontSize: '0.75rem', color: '#6b7280', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem' }}>
                Analyzing impact correlation...
                <div style={{ marginTop: '0.5rem', width: '100%', height: '2px', background: 'rgba(255,255,255,0.1)' }}>
                  <motion.div
                    style={{ height: '100%', background: '#ff3333' }}
                    initial={{ width: 0 }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 8 }}
                  />
                </div>
              </div>

              <button
                onClick={clearEvent}
                style={{
                  marginTop: '1.5rem',
                  width: '100%',
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  color: 'white',
                  padding: '0.75rem',
                  borderRadius: '0.5rem',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 'bold',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  transition: 'background 0.2s'
                }}
                onMouseOver={(e) => e.target.style.background = 'rgba(255, 255, 255, 0.2)'}
                onMouseOut={(e) => e.target.style.background = 'rgba(255, 255, 255, 0.1)'}
              >
                Return to Monitor
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Central Info Card (Hover) */}
        <div style={{ pointerEvents: 'auto', display: 'flex', justifyContent: 'center' }}>
          {activeNode && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="info-card"
            >
              <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '0.5rem', color: '#00f3ff' }}>{activeNode.name}</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', fontSize: '0.875rem' }}>
                <div style={{ color: '#9ca3af' }}>Price</div>
                <div style={{ textAlign: 'right', fontFamily: 'monospace' }}>${activeNode.price.toFixed(2)}</div>

                <div style={{ color: '#9ca3af' }}>Sector</div>
                <div style={{ textAlign: 'right' }}>{activeNode.sector}</div>

                <div style={{ color: '#9ca3af' }}>Volatility</div>
                <div style={{ textAlign: 'right', color: activeNode.volatility > 0.1 ? '#ff3333' : '#4ade80' }}>
                  {(activeNode.volatility * 100).toFixed(1)}%
                </div>
              </div>
            </motion.div>
          )}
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
