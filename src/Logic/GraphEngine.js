import * as THREE from 'three';

// --- Types ---
// Node Types: 'COMPANY', 'SECTOR', 'INDEX', 'COMMODITY'
// Edge Types: 'COMPETITOR', 'SUPPLY_CHAIN', 'CORRELATION', 'PARENT'

export class GraphNode {
    constructor(id, type, name, price, sector = 'General', symbol = '') {
        this.id = id;
        this.type = type; // 'COMPANY', 'SECTOR', etc.
        this.name = name;
        this.symbol = symbol; // Add symbol for matching
        this.price = price;
        this.basePrice = price;
        this.originalBasePrice = price; // Store for reset
        this.volatility = 0.01; // 0 to 1
        this.sector = sector;

        // 3D Position (will be set by layout layout engine or manually)
        this.position = new THREE.Vector3(0, 0, 0);
        this.targetHeight = 0; // For visualization animation
        this.currentHeight = 0;

        // Simulation state
        this.momentum = 0;
        this.influenceAccumulator = 0; // Temporary buffer for next tick
    }

    update(dt) {
        // Smooth exponential lerp toward basePrice (no momentum oscillation)
        // lerpFactor controls speed: higher = faster response
        const lerpFactor = 1.0 - Math.exp(-2.0 * dt); // ~2.0 = moderate speed
        this.price += (this.basePrice - this.price) * lerpFactor;

        // Height mapping for 3D (capped to prevent overflow)
        const change = (this.price - this.originalBasePrice) / this.originalBasePrice;
        this.targetHeight = Math.max(-3.0, Math.min(3.0, change * 5.0));

        // Smooth height transition (also exponential)
        const heightLerp = 1.0 - Math.exp(-3.0 * dt);
        this.currentHeight += (this.targetHeight - this.currentHeight) * heightLerp;
    }

    applyShock(magnitude) {
        // Clamp magnitude to prevent extreme spikes
        const clampedMag = Math.max(-15, Math.min(15, magnitude));

        // Shift the BASE price — the exponential lerp in update() will smoothly animate toward it
        const percentChange = clampedMag * 0.01;
        this.basePrice = this.basePrice * (1 + percentChange);

        this.volatility = Math.min(0.5, this.volatility + Math.abs(clampedMag) * 0.05);
    }

    reset() {
        // Reset basePrice — the exponential lerp in update() handles smooth return
        this.basePrice = this.originalBasePrice;
        this.volatility = 0.01;
    }
}

export class GraphEdge {
    constructor(sourceId, targetId, weight = 0.5, type = 'CORRELATION') {
        this.source = sourceId;
        this.target = targetId;
        this.weight = weight; // -1 to 1
        this.type = type;

        // Visualization state
        this.pulse = 0; // 0 to 1, for glowing effect
    }
}

// --- Logic ---

export function generateMockGraph() {
    const nodes = {};
    const edges = [];

    // Helper — now takes explicit position
    const addNode = (id, type, name, price, sector, x, z, symbol = '') => {
        nodes[id] = new GraphNode(id, type, name, price, sector, symbol);
        nodes[id].position.set(x, 0, z);
    };

    const addEdge = (u, v, w, t) => {
        edges.push(new GraphEdge(u, v, w, t));
    };

    // ── Sector Layout (well-separated clusters) ──
    // Tech cluster: LEFT area (centered at -18, 0)
    addNode('sec_tech', 'SECTOR', 'Technology', 1000, 'Tech', -18, 0, 'XLK');
    addNode('cmp_nvda', 'COMPANY', 'NVIDIA', 800, 'Tech', -24, -6, 'NVDA');
    addNode('cmp_amd', 'COMPANY', 'AMD', 160, 'Tech', -18, -8, 'AMD');
    addNode('cmp_intc', 'COMPANY', 'Intel', 40, 'Tech', -12, -5, 'INTC');

    // Energy cluster: CENTER area (centered at 2, 8)
    addNode('sec_energy', 'SECTOR', 'Energy', 1000, 'Energy', 2, 8, 'XLE');
    addNode('cmp_xom', 'COMPANY', 'Exxon', 100, 'Energy', -4, 14, 'XOM');
    addNode('cmp_cvx', 'COMPANY', 'Chevron', 150, 'Energy', 2, 16, 'CVX');
    addNode('com_oil', 'COMMODITY', 'Crude Oil', 80, 'Energy', 8, 13, 'CL=F');

    // Finance cluster: RIGHT area (centered at 20, -4)
    addNode('sec_finance', 'SECTOR', 'Finance', 1000, 'Finance', 20, -4, 'XLF');
    addNode('cmp_jpm', 'COMPANY', 'JPMorgan', 180, 'Finance', 14, -9, 'JPM');
    addNode('cmp_gs', 'COMPANY', 'Goldman Sachs', 380, 'Finance', 20, -11, 'GS');

    // ── Edges (unchanged) ──
    addEdge('sec_tech', 'cmp_nvda', 0.8, 'SECTOR_EXP');
    addEdge('sec_tech', 'cmp_amd', 0.8, 'SECTOR_EXP');
    addEdge('sec_tech', 'cmp_intc', 0.6, 'SECTOR_EXP');

    addEdge('sec_energy', 'cmp_xom', 0.9, 'SECTOR_EXP');
    addEdge('sec_energy', 'cmp_cvx', 0.9, 'SECTOR_EXP');
    addEdge('com_oil', 'sec_energy', 0.95, 'COMMODITY_DEP');

    addEdge('sec_finance', 'cmp_jpm', 0.9, 'SECTOR_EXP');
    addEdge('sec_finance', 'cmp_gs', 0.9, 'SECTOR_EXP');

    addEdge('cmp_nvda', 'cmp_amd', 0.7, 'COMPETITOR');
    addEdge('cmp_amd', 'cmp_intc', 0.5, 'COMPETITOR');
    addEdge('cmp_xom', 'cmp_cvx', 0.8, 'CORRELATION');

    return { nodes, edges };
}

export function propagateShock(nodes, edges, startNodeId, initialImpact, decay = 0.5) {
    if (!nodes[startNodeId]) return new Set();

    // Simple BFS with attenuation
    const queue = [{ id: startNodeId, force: initialImpact, depth: 0 }];
    const visited = new Set();
    const affected = new Set(); // Track significant impacts

    while (queue.length > 0) {
        const { id, force, depth } = queue.shift();

        if (visited.has(id)) continue;
        visited.add(id);

        if (depth > 3) continue; // Max depth
        if (Math.abs(force) < 0.1) continue; // Min threshold

        // Track as affected for UI highlighting
        affected.add(id);

        // Apply to current node
        const node = nodes[id];
        node.applyShock(force * 2.0); // Reduced visual scaling to prevent overflow

        // Propagate to neighbors
        const connectedEdges = edges.filter(e => e.source === id || e.target === id);

        connectedEdges.forEach(edge => {
            const neighborId = edge.source === id ? edge.target : edge.source;
            if (!visited.has(neighborId)) { // Fix infinite loop potentially if graph has cycles? Visited handles it.
                // Decay based on edge weight and consistent decay factor
                const transmission = edge.weight * decay;
                queue.push({
                    id: neighborId,
                    force: force * transmission,
                    depth: depth + 1
                });

                // Trigger edge pulse visual
                edge.pulse = 1.0;
            }
        });
    }

    return affected;
}
