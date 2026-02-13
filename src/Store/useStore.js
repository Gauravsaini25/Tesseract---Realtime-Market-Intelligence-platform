import { create } from 'zustand';
import { generateMockGraph, propagateShock } from '../Logic/GraphEngine';
import { analyzeEvent, fetchNodeInfo } from '../Logic/api';

const useStore = create((set, get) => ({
    nodes: {},
    edges: [],
    selectedNode: null,
    hoveredNode: null,

    // Event State
    activeEvent: null,
    affectedNodes: new Set(),
    isAnalyzingEvent: false,

    // Node info cache (real-time data for hover)
    nodeInfoCache: {},
    nodeInfoLoading: {},

    // Simulation
    isPlaying: true,
    simulationSpeed: 1.0,

    // Camera / Interaction
    isAutoRotating: true,
    toggleAutoRotate: () => set((state) => ({ isAutoRotating: !state.isAutoRotating })),

    // Wave Motion
    isWaveAnimating: true,
    toggleWaveAnimation: () => set((state) => ({ isWaveAnimating: !state.isWaveAnimating })),

    initGraph: () => {
        const { nodes, edges } = generateMockGraph();
        set({ nodes, edges });
    },

    selectNode: (nodeId) => set({ selectedNode: nodeId }),
    setHoveredNode: (nodeId) => {
        set({ hoveredNode: nodeId });

        // Auto-fetch real-time info on hover
        if (nodeId) {
            const node = get().nodes[nodeId];
            if (node && node.symbol) {
                get().fetchNodeInfoData(node.symbol);
            }
        }
    },

    // ── Fetch Node Info (real-time, cached) ──────────────────────────
    fetchNodeInfoData: async (symbol) => {
        const { nodeInfoCache, nodeInfoLoading } = get();

        // Skip if already cached (within 5 minutes) or currently loading
        const cached = nodeInfoCache[symbol];
        if (cached && (Date.now() - cached._fetchedAt < 5 * 60 * 1000)) return;
        if (nodeInfoLoading[symbol]) return;

        set({ nodeInfoLoading: { ...get().nodeInfoLoading, [symbol]: true } });

        try {
            const info = await fetchNodeInfo(symbol);
            info._fetchedAt = Date.now();
            set({
                nodeInfoCache: { ...get().nodeInfoCache, [symbol]: info },
                nodeInfoLoading: { ...get().nodeInfoLoading, [symbol]: false },
            });
        } catch (e) {
            console.error(`Failed to fetch node info for ${symbol}:`, e);
            set({ nodeInfoLoading: { ...get().nodeInfoLoading, [symbol]: false } });
        }
    },

    // ── AI-Powered Event Analysis ────────────────────────────────────
    triggerEvent: async (eventText) => {
        const { nodes, edges } = get();

        set({
            isAnalyzingEvent: true,
            activeEvent: {
                title: eventText,
                description: 'Analyzing event impact with AI...',
                timestamp: Date.now(),
                analysis: null,
            },
            affectedNodes: new Set(),
        });

        // Build stocks list from graph nodes
        const stocks = Object.values(nodes)
            .filter(n => n.symbol) // Only nodes with real symbols
            .map(n => ({
                symbol: n.symbol,
                name: n.name,
                sector: n.sector,
                type: n.type,
            }));

        try {
            const analysis = await analyzeEvent(eventText, stocks);

            // Apply shocks based on AI analysis
            const affected = new Set();

            if (analysis.affectedStocks && analysis.affectedStocks.length > 0) {
                analysis.affectedStocks.forEach(stock => {
                    // Find the graph node matching this symbol
                    const nodeEntry = Object.entries(nodes).find(([_, n]) =>
                        n.symbol && n.symbol.toUpperCase() === stock.symbol.toUpperCase()
                    );

                    if (nodeEntry) {
                        const [nodeId, node] = nodeEntry;
                        // Apply shock DIRECTLY — don't use propagateShock BFS
                        // because the AI already analyzed every stock's impact.
                        // BFS would bleed negative shocks into positive ones.
                        const magnitude = (stock.impact / 100) * 30;
                        const signedMagnitude = stock.direction === 'Fall' ? -magnitude : magnitude;

                        node.applyShock(signedMagnitude);
                        affected.add(nodeId);

                        // Pulse connected edges for visual effect
                        edges.forEach(edge => {
                            if (edge.source === nodeId || edge.target === nodeId) {
                                edge.pulse = 1.0;
                            }
                        });
                    }
                });
            }

            set({
                isAnalyzingEvent: false,
                activeEvent: {
                    title: eventText,
                    description: analysis.summary || 'Analysis complete.',
                    timestamp: Date.now(),
                    analysis: analysis,
                },
                affectedNodes: affected,
            });

        } catch (error) {
            console.error('Event analysis failed:', error);
            // Fallback to basic behavior
            const keys = Object.keys(nodes);
            const targetId = keys[Math.floor(Math.random() * keys.length)];
            const impact = (Math.random() - 0.5) * 40.0;
            const affected = propagateShock(nodes, edges, targetId, impact);

            set({
                isAnalyzingEvent: false,
                activeEvent: {
                    title: eventText,
                    description: `Analysis failed. Simulated volatility on ${nodes[targetId].name}.`,
                    timestamp: Date.now(),
                    analysis: null,
                },
                affectedNodes: affected,
            });
        }
    },

    clearEvent: () => {
        // Reset graph state
        const { nodes } = get();

        Object.values(nodes).forEach(node => {
            if (node.reset) node.reset();
            else {
                node.basePrice = node.originalBasePrice || node.price;
            }
        });

        set({ activeEvent: null, affectedNodes: new Set(), isAnalyzingEvent: false });
    },

    stepSimulation: (dt) => {
        const { nodes, isPlaying } = get();
        if (!isPlaying) return;

        Object.values(nodes).forEach(node => {
            node.update(dt);
        });

        const { edges } = get();
        edges.forEach(edge => {
            if (edge.pulse > 0) edge.pulse = Math.max(0, edge.pulse - 2.0 * dt);
        });
    }
}));

export default useStore;
