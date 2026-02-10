import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, Stars } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import * as THREE from 'three';
import useStore from '../Store/useStore';
import WaveGrid from './WaveGrid';
import GraphNodes from './GraphNodes';
import GraphEdges from './GraphEdges';

const Scene = () => {
    const initGraph = useStore((state) => state.initGraph);
    const selectedNode = useStore((state) => state.selectedNode);
    const nodes = useStore((state) => state.nodes);
    const isAutoRotating = useStore((state) => state.isAutoRotating);

    const controlsRef = useRef();

    useEffect(() => {
        initGraph();
    }, [initGraph]);

    const CameraController = () => {
        useFrame((state) => {
            if (selectedNode && nodes[selectedNode]) {
                const target = nodes[selectedNode].position;
                if (controlsRef.current) {
                    controlsRef.current.target.lerp(target, 0.05);
                }
            }
        });
        return null;
    };

    return (
        <Canvas
            gl={{ antialias: false, toneMappingExposure: 1.2, toneMapping: THREE.ReinhardToneMapping }}
            dpr={[1, 2]}
        >
            <PerspectiveCamera makeDefault position={[0, 15, 30]} fov={45} />
            <OrbitControls
                ref={controlsRef}
                maxPolarAngle={Math.PI / 2 - 0.05}
                minDistance={5}
                maxDistance={60}
                enablePan={true}
                enableZoom={true}
                autoRotate={isAutoRotating && !selectedNode} // Use global store toggle
                autoRotateSpeed={0.5}
                enableDamping={true}
                dampingFactor={0.05}
            />

            <ambientLight intensity={0.1} color="#001e36" />
            <pointLight position={[20, 20, 20]} intensity={1.5} color="#00f3ff" distance={50} decay={2} />
            <pointLight position={[-20, 10, -20]} intensity={1} color="#ff00aa" distance={50} decay={2} />
            <hemisphereLight skyColor="#004987" groundColor="#000000" intensity={0.3} />

            <color attach="background" args={['#050810']} />
            <fog attach="fog" args={['#050810', 10, 80]} />
            <Stars radius={100} depth={50} count={3000} factor={3} saturation={0} fade speed={0.5} />

            <group position={[0, 0, 0]}>
                <WaveGrid />
                <GraphNodes />
                <GraphEdges />
            </group>

            <EffectComposer disableNormalPass>
                <Bloom
                    luminanceThreshold={0.1}
                    mipmapBlur
                    intensity={1.0}
                    radius={0.5}
                    levels={8}
                />
                <Noise opacity={0.02} />
                <Vignette eskil={false} offset={0.3} darkness={0.8} />
            </EffectComposer>

            <CameraController />
            <SimulationLoop />
        </Canvas>
    );
};

const SimulationLoop = () => {
    const step = useStore(s => s.stepSimulation);
    useFrame((state, delta) => {
        step(Math.min(delta, 0.1));
    });
    return null;
};

export default Scene;
